import type {
  MercatorBbox,
  WaymarkedTrailRoute,
  WaymarkedTrailSegment,
} from "~/integrations/waymarkedtrails/client";
import { fetchRoutesByArea, fetchRouteSegments } from "~/integrations/waymarkedtrails/client";

import type { TrailBbox, TrailCollection, TrailFeature } from "./contract";

/** Half of the EPSG:3857 extent, in metres; the projection the API speaks. */
const MERCATOR_RANGE = 20_037_508.342789244;

const isFiniteCoordinate = (value: number, limit: number) =>
  Number.isFinite(value) && Math.abs(value) <= limit;

const longitudeToMercator = (longitude: number) => (longitude * MERCATOR_RANGE) / 180;

const latitudeToMercator = (latitude: number) =>
  (Math.log(Math.tan(Math.PI / 4 + (latitude * Math.PI) / 360)) * MERCATOR_RANGE) / Math.PI;

/** Reprojects the WGS84 box into the EPSG:3857 metres the API expects. */
export const mercatorBbox = (bbox: TrailBbox): MercatorBbox => ({
  west: longitudeToMercator(bbox.west),
  south: latitudeToMercator(bbox.south),
  east: longitudeToMercator(bbox.east),
  north: latitudeToMercator(bbox.north),
});

/** Rounds to 5 decimals (~1 m) so identical tiles serialize identically. */
const roundCoordinate = (value: number) => Number(value.toFixed(5));

const mercatorToPosition = ([x, y]: [number, number]): [number, number] => [
  roundCoordinate((x * 180) / MERCATOR_RANGE),
  roundCoordinate(
    ((2 * Math.atan(Math.exp((y * Math.PI) / MERCATOR_RANGE)) - Math.PI / 2) * 180) / Math.PI,
  ),
];

/** The API's route levels map onto the OSM network tags the client knows. */
const NETWORK_BY_GROUP: Record<string, string> = {
  INT: "iwn",
  NAT: "nwn",
  REG: "rwn",
  LOC: "lwn",
};

export const routeNetwork = (group: string | undefined): string | null =>
  group === undefined ? null : (NETWORK_BY_GROUP[group] ?? null);

/** Colours an osmc symbol id can name; `white` is a field, never the trail. */
const SYMBOL_COLOURS = new Set([
  "red",
  "blue",
  "green",
  "yellow",
  "black",
  "orange",
  "purple",
  "brown",
  "gray",
  "grey",
  "maroon",
]);

/**
 * Extracts the trail colour from a rendered symbol id. The id is
 * `{vocabulary}_{LEVEL}_{tokens...}`, where the tokens name the symbol's
 * colours and shapes: `osmc_REG_white_black-bar` (white field, black bar),
 * `kct_NAT_red-major` (red main route), `ctb_LOC_yellow_00440056`. The first
 * named colour wins, `white` is a field and never the trail, hex codes are
 * ignored, and ref badges (`ref_INT_...`) carry no colour at all.
 */
export const routeColour = (symbolId: string | undefined): string | null => {
  if (!symbolId) {
    return null;
  }

  for (const token of symbolId.split("_").slice(2)) {
    const colour = token.split("-")[0];

    if (colour !== "white" && SYMBOL_COLOURS.has(colour)) {
      return colour === "grey" ? "gray" : colour;
    }
  }

  return null;
};

const segmentLines = (
  geometry: NonNullable<WaymarkedTrailSegment["geometry"]>,
): [number, number][][] => {
  const lines = geometry.type === "MultiLineString" ? geometry.coordinates : [geometry.coordinates];
  const converted: [number, number][][] = [];

  for (const line of lines) {
    const positions: [number, number][] = [];

    for (const coordinate of line) {
      if (!Array.isArray(coordinate) || coordinate.length < 2) {
        continue;
      }

      const position = mercatorToPosition(coordinate);

      if (!isFiniteCoordinate(position[0], 180) || !isFiniteCoordinate(position[1], 85.05112878)) {
        continue;
      }

      positions.push(position);
    }

    if (positions.length >= 2) {
      converted.push(positions);
    }
  }

  return converted;
};

/** Joins route metadata with clipped geometry into the GeoJSON the map draws. */
export const toTrailCollection = (
  routes: WaymarkedTrailRoute[],
  segments: WaymarkedTrailSegment[],
): TrailCollection => {
  const routeById = new Map(routes.map((route) => [route.id, route]));
  const features: TrailFeature[] = [];

  for (const segment of segments) {
    if (segment.id === undefined || !segment.geometry) {
      continue;
    }

    const lines = segmentLines(segment.geometry);
    if (lines.length === 0) {
      continue;
    }

    const route = routeById.get(segment.id);

    features.push({
      type: "Feature",
      id: `r${segment.id}`,
      properties: {
        // Many routes carry only a ref; it beats a generic popup title.
        name: route?.name ?? route?.ref ?? null,
        network: routeNetwork(route?.group),
        colour: routeColour(route?.symbol_id),
        // Full osmc tags and lengths live behind a per-route details call;
        // the map renders name, network, and colour only.
        osmcSymbol: null,
        distanceKm: null,
      },
      geometry: { type: "MultiLineString", coordinates: lines },
    });
  }

  return { type: "FeatureCollection", features };
};

/** Fetches and joins one bbox from the Waymarked Trails API. Throws on a failed request. */
export const fetchTrailCollection = async (
  bbox: TrailBbox,
  endpoint?: string,
): Promise<TrailCollection> => {
  const mercator = mercatorBbox(bbox);
  const routes = await fetchRoutesByArea(mercator, endpoint);

  if (routes.length === 0) {
    return { type: "FeatureCollection", features: [] };
  }

  const segments = await fetchRouteSegments(
    mercator,
    routes.map((route) => route.id),
    endpoint,
  );

  return toTrailCollection(routes, segments);
};
