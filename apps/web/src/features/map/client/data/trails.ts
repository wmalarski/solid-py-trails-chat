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
 * into the numeric id feature-state needs. Trail lines no longer use feature
 * state, but the derived endpoint markers still do.
 */
export const featureIdHash = (key: string): number => {
  let hash = 0;

  for (const character of key) {
    hash = (hash * 31 + (character.codePointAt(0) ?? 0)) % 2_147_483_647;
  }

  return hash;
};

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

/** One drawable run of a route, shifted into a lane when its path is shared. */
type TrailDisplayFeature = {
  type: "Feature";
  id?: string | number;
  properties: TrailFeature["properties"] & { laneOffset: number };
  geometry: { type: "LineString"; coordinates: [number, number][] };
};

type TrailDisplayCollection = {
  type: "FeatureCollection";
  features: TrailDisplayFeature[];
};

/**
 * Coordinates arrive rounded to five decimals, so two relations that reuse an
 * OSM way produce identical segment endpoints. Rounding here absorbs the
 * occasional tile-boundary difference without merging genuinely separate paths.
 */
const SEGMENT_PRECISION = 5;

const positionKey = ([longitude, latitude]: [number, number]) =>
  `${longitude.toFixed(SEGMENT_PRECISION)},${latitude.toFixed(SEGMENT_PRECISION)}`;

/** Canonical, direction-independent key for one segment. */
const segmentKey = (from: [number, number], to: [number, number]) => {
  const left = positionKey(from);
  const right = positionKey(to);

  return left < right ? `${left}|${right}` : `${right}|${left}`;
};

/** Every non-degenerate segment of one clipped line. */
const segmentsOf = (line: TrailLine): [number, number][][] => {
  const segments: [number, number][][] = [];

  for (let index = 1; index < line.length; index += 1) {
    const from = line[index - 1];
    const to = line[index];

    if (from && to && positionKey(from) !== positionKey(to)) {
      segments.push([from, to]);
    }
  }

  return segments;
};

/**
 * Maps each canonical segment to the routes that walk it and the direction each
 * one takes, which is needed to put reversed copies on the opposite side.
 */
const collectSegmentRoutes = (collection: TrailCollection) => {
  const segmentRoutes = new Map<string, Map<string, boolean>>();

  for (const feature of collection.features) {
    const routeKey = featureKey(feature);

    for (const line of feature.geometry.coordinates) {
      for (const [from, to] of segmentsOf(line)) {
        const key = segmentKey(from, to);
        const forward = positionKey(from) <= positionKey(to);
        const routes = segmentRoutes.get(key);

        if (routes) {
          routes.set(routeKey, forward);
        } else {
          segmentRoutes.set(key, new Map([[routeKey, forward]]));
        }
      }
    }
  }

  return segmentRoutes;
};

type SegmentGroup = {
  /** Lane index relative to the shared path's centre, per route. */
  lanes: Map<string, number>;
  /** Direction the first route walks this segment, the lane reference. */
  referenceForward: boolean;
};

/** Centres the co-travelling routes around the shared path, ordered by key. */
const createSegmentLanes = (segmentRoutes: ReturnType<typeof collectSegmentRoutes>) => {
  const segmentLanes = new Map<string, SegmentGroup>();

  for (const [key, routes] of segmentRoutes) {
    if (routes.size < 2) {
      continue;
    }

    const ordered = [...routes.keys()].toSorted();
    const reference = ordered[0];

    if (reference === undefined) {
      continue;
    }

    const lanes = new Map<string, number>();

    for (const [index, routeKey] of ordered.entries()) {
      lanes.set(routeKey, index - (ordered.length - 1) / 2);
    }

    segmentLanes.set(key, {
      lanes,
      referenceForward: routes.get(reference) === true,
    });
  }

  return segmentLanes;
};

type SegmentLanes = ReturnType<typeof createSegmentLanes>;

const laneOffsetFor = (
  segmentLanes: SegmentLanes,
  from: [number, number],
  to: [number, number],
  routeKey: string,
): number => {
  const group = segmentLanes.get(segmentKey(from, to));
  const lane = group?.lanes.get(routeKey);

  if (!group || lane === undefined) {
    return 0;
  }

  // Compare against the group's reference route, not a fixed compass order:
  // winding paths flip their canonical endpoint order from segment to segment.
  const forward = positionKey(from) <= positionKey(to);

  return forward === group.referenceForward ? lane : -lane;
};

const displayFeature = (
  feature: TrailFeature,
  laneOffset: number,
  coordinates: [number, number][],
): TrailDisplayFeature => ({
  type: "Feature",
  ...(feature.id === undefined ? {} : { id: feature.id }),
  properties: { ...feature.properties, laneOffset },
  geometry: { type: "LineString", coordinates },
});

/** Cuts one line wherever the set of co-travelling routes changes. */
const splitLineIntoLanes = (
  feature: TrailFeature,
  line: TrailLine,
  routeKey: string,
  segmentLanes: SegmentLanes,
): TrailDisplayFeature[] => {
  const first = line[0];
  const second = line[1];

  if (!first || !second) {
    return [];
  }

  const features: TrailDisplayFeature[] = [];
  let runStart = 0;
  let runLane = laneOffsetFor(segmentLanes, first, second, routeKey);

  for (let index = 1; index < line.length - 1; index += 1) {
    const from = line[index];
    const to = line[index + 1];

    if (!from || !to) {
      continue;
    }

    const lane = laneOffsetFor(segmentLanes, from, to, routeKey);

    if (lane === runLane) {
      continue;
    }

    features.push(displayFeature(feature, runLane, line.slice(runStart, index + 1)));
    runStart = index;
    runLane = lane;
  }

  features.push(displayFeature(feature, runLane, line.slice(runStart)));

  return features;
};

/**
 * Splits trails into drawable runs and gives every run a lane offset, so routes
 * that share a path are painted beside each other like the dashed routes on a
 * paper map instead of on top of one another.
 *
 * Two passes: collect every route that uses each canonical segment, then walk
 * each line and cut it wherever the set of co-travelling routes changes. Routes
 * are ordered by their stable key, so the lanes do not depend on tile order.
 */
export const offsetTrailCollection = (collection: TrailCollection): TrailDisplayCollection => {
  const segmentLanes = createSegmentLanes(collectSegmentRoutes(collection));
  const features = collection.features.flatMap((feature) => {
    const routeKey = featureKey(feature);

    return feature.geometry.coordinates.flatMap((line) =>
      splitLineIntoLanes(feature, line, routeKey, segmentLanes),
    );
  });

  return { type: "FeatureCollection", features };
};
