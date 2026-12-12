import type { TrailBbox, TrailCollection, TrailFeature } from "~/features/map/trails";
import { parseTrailCollection } from "~/features/map/worker/contract";
import type { HonoClient } from "~/integrations/hono-client/create-client";

import { readCachedTrailTile, writeCachedTrailTile } from "./trails-cache";

/** Same-origin gateway route that proxies and edge-caches trail data. */
export const TRAILS_ENDPOINT = "/api/trails";

const REQUEST_TIMEOUT_MS = 30_000;
const VIEWPORT_PADDING = 0.25;
const MAX_MERCATOR_LAT = 85.05112878;

/** Slippy-map levels that keep one request useful without returning a region. */
const MIN_TILE_ZOOM = 7;
const MAX_TILE_ZOOM = 13;

/** Panning at low zoom must not fan out into dozens of upstream trail queries. */
const MAX_TILES_PER_LOAD = 24;

export type TrailTile = {
  key: string;
  z: number;
  x: number;
  y: number;
  bounds: TrailBbox;
};

const clamp = (value: number, minimum: number, maximum: number) =>
  Math.min(maximum, Math.max(minimum, value));

const longitudeToTile = (longitude: number, zoom: number) =>
  Math.floor(((longitude + 180) / 360) * 2 ** zoom);

const latitudeToTile = (latitude: number, zoom: number) => {
  const clamped = clamp(latitude, -MAX_MERCATOR_LAT, MAX_MERCATOR_LAT);
  const radians = (clamped * Math.PI) / 180;

  return Math.floor(
    ((1 - Math.log(Math.tan(radians) + 1 / Math.cos(radians)) / Math.PI) / 2) * 2 ** zoom,
  );
};

const tileToLongitude = (x: number, zoom: number) => (x / 2 ** zoom) * 360 - 180;

const tileToLatitude = (y: number, zoom: number) => {
  const n = Math.PI - (2 * Math.PI * y) / 2 ** zoom;

  return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
};

const padBounds = (bounds: TrailBbox): TrailBbox => {
  const longitudePad = Math.max((bounds.east - bounds.west) * VIEWPORT_PADDING, 0.01);
  const latitudePad = Math.max((bounds.north - bounds.south) * VIEWPORT_PADDING, 0.01);

  return {
    west: clamp(bounds.west - longitudePad, -180, 180),
    south: clamp(bounds.south - latitudePad, -MAX_MERCATOR_LAT, MAX_MERCATOR_LAT),
    east: clamp(bounds.east + longitudePad, -180, 180),
    north: clamp(bounds.north + latitudePad, -MAX_MERCATOR_LAT, MAX_MERCATOR_LAT),
  };
};

const tilesForBounds = (bounds: TrailBbox, zoom: number): TrailTile[] => {
  if (bounds.east <= bounds.west || bounds.north <= bounds.south) {
    return [];
  }

  const lastIndex = 2 ** zoom - 1;
  const minX = clamp(longitudeToTile(bounds.west, zoom), 0, lastIndex);
  const maxX = clamp(longitudeToTile(bounds.east, zoom), 0, lastIndex);
  const minY = clamp(latitudeToTile(bounds.north, zoom), 0, lastIndex);
  const maxY = clamp(latitudeToTile(bounds.south, zoom), 0, lastIndex);

  const tiles: TrailTile[] = [];

  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      tiles.push({
        key: `${zoom}/${x}/${y}`,
        z: zoom,
        x,
        y,
        bounds: {
          west: tileToLongitude(x, zoom),
          south: tileToLatitude(y + 1, zoom),
          east: tileToLongitude(x + 1, zoom),
          north: tileToLatitude(y, zoom),
        },
      });
    }
  }

  return tiles;
};

/**
 * Chooses a tile grid for the padded viewport. It starts at the current zoom
 * and steps out until the grid fits the per-load cap; a world view returns no
 * tiles because a single upstream response for that area would be enormous.
 */
export const trailTilesForViewport = (bounds: TrailBbox, zoom: number): TrailTile[] => {
  const padded = padBounds(bounds);
  let tileZoom = clamp(Math.floor(zoom), MIN_TILE_ZOOM, MAX_TILE_ZOOM);
  let tiles = tilesForBounds(padded, tileZoom);

  while (tiles.length > MAX_TILES_PER_LOAD && tileZoom > MIN_TILE_ZOOM) {
    tileZoom -= 1;
    tiles = tilesForBounds(padded, tileZoom);
  }

  return tiles.length <= MAX_TILES_PER_LOAD ? tiles : [];
};

const bboxQuery = (bounds: TrailBbox) =>
  [bounds.west, bounds.south, bounds.east, bounds.north]
    .map((coordinate) => coordinate.toFixed(5))
    .join(",");

/** Bump when the cached payload shape changes; old keys stay untouched. */
const TRAILS_DATA_VERSION = "v1";
const tileCacheKey = (tile: TrailTile) => `${TRAILS_DATA_VERSION}/${tile.key}`;

const requestTrailTile = async (client: HonoClient, tile: TrailTile): Promise<TrailCollection> => {
  const cached = await readCachedTrailTile(tileCacheKey(tile));
  if (cached) {
    return cached;
  }

  const response = await client.api.trails.$get(
    { query: { bbox: bboxQuery(tile.bounds), v: TRAILS_DATA_VERSION } },
    {
      init: {
        headers: { accept: "application/geo+json" },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      },
    },
  );

  if (!response.ok) {
    throw new Error(`Trail data request failed (${response.status}).`);
  }

  const collection = parseTrailCollection(await response.json());

  if (!collection) {
    throw new Error("Trail data response did not match the trail collection contract.");
  }

  await writeCachedTrailTile(tileCacheKey(tile), collection);

  return collection;
};

const inflightTiles = new Map<string, Promise<TrailCollection>>();

/**
 * Loads one tile through the shared Hono client, sharing the in-flight promise
 * with every caller that needs the same tile and filling the IndexedDB cache
 * before resolving.
 */
export const loadTrailTile = (client: HonoClient, tile: TrailTile): Promise<TrailCollection> => {
  const existing = inflightTiles.get(tile.key);
  if (existing) {
    return existing;
  }

  const request = requestTrailTile(client, tile).finally(() => {
    inflightTiles.delete(tile.key);
  });

  inflightTiles.set(tile.key, request);

  return request;
};

const featureKey = (feature: TrailFeature) => {
  if (feature.id !== undefined && feature.id !== null) {
    return String(feature.id);
  }

  const firstPoint = feature.geometry.coordinates[0]?.[0];

  return `${feature.properties.name ?? "route"}:${firstPoint?.[0] ?? ""}:${firstPoint?.[1] ?? ""}`;
};

/**
 * MapLibre drops non-numeric GeoJSON feature ids, so hash the stable route key
 * into the numeric id feature-state needs.
 */
export const featureIdHash = (key: string): number => {
  let hash = 0;

  for (const character of key) {
    hash = (hash * 31 + (character.codePointAt(0) ?? 0)) % 2_147_483_647;
  }

  return hash;
};

/** Replaces route ids with the numeric ids MapLibre keeps for feature-state. */
export const withNumericTrailIds = (collection: TrailCollection): TrailCollection => ({
  ...collection,
  features: collection.features.map((feature) => ({
    ...feature,
    id: featureIdHash(featureKey(feature)),
  })),
});

type TrailLine = TrailFeature["geometry"]["coordinates"][number];

const lineKey = (line: TrailLine) =>
  line.map(([longitude, latitude]) => `${longitude},${latitude}`).join(";");

/**
 * Combines the lines two tiles returned for one route.
 *
 * The upstream API clips every response to its bbox, so a route crossing a
 * tile edge arrives as one clipped piece per tile. Replacing the earlier piece
 * with the latest one would leave only whichever tile resolved last on screen,
 * making routes flicker as tiles stream in. The union is also idempotent, so
 * cached and freshly fetched tiles can be merged in any order.
 */
const mergeFeature = (existing: TrailFeature, incoming: TrailFeature): TrailFeature => {
  const lines = new Map<string, TrailLine>();

  for (const line of existing.geometry.coordinates) {
    lines.set(lineKey(line), line);
  }

  for (const line of incoming.geometry.coordinates) {
    lines.set(lineKey(line), line);
  }

  // Sort by the line key so the merged geometry does not depend on the order
  // in which cached and fetched tiles resolve.
  const coordinates = [...lines.entries()]
    .sort(([left], [right]) => {
      if (left === right) {
        return 0;
      }

      return left < right ? -1 : 1;
    })
    .map(([, line]) => line);

  return {
    ...incoming,
    geometry: { type: "MultiLineString", coordinates },
  };
};

/**
 * Merges tile responses into one source collection. Adjacent tiles return the
 * same long route clipped to their own bounds, so features are keyed by their
 * OSM id and their clipped lines are joined instead of overwritten.
 */
export const mergeTrailCollections = (collections: Iterable<TrailCollection>): TrailCollection => {
  const features = new Map<string, TrailFeature>();

  for (const collection of collections) {
    for (const feature of collection.features) {
      const key = featureKey(feature);
      const existing = features.get(key);

      features.set(key, existing ? mergeFeature(existing, feature) : feature);
    }
  }

  return { type: "FeatureCollection", features: [...features.values()] };
};
