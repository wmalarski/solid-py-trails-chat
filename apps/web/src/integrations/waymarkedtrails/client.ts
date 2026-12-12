/**
 * Waymarked Trails hiking API; the Worker both proxies and edge-caches its
 * answers. The public instance is a community service, so `TRAILS_API_URL`
 * can point at a self-hosted copy of the same API instead.
 *
 * Both listing endpoints take the bbox in EPSG:3857 metres — WGS84 degrees
 * silently return empty results — and answer with Web Mercator geometries.
 */
const DEFAULT_TRAILS_ENDPOINT = "https://hiking.waymarkedtrails.org";

/** Two upstream calls share the client's 30s tile budget; cap each below half. */
const TRAILS_TIMEOUT_MS = 12_000;

/** `list/by_area` caps its own `limit` at 100; dense boxes may lose routes. */
const MAX_ROUTES_PER_QUERY = 100;

/** An EPSG:3857 bounding box in metres, west/south/east/north. */
export type MercatorBbox = {
  west: number;
  south: number;
  east: number;
  north: number;
};

/** One route summary from `list/by_area`. */
export type WaymarkedTrailRoute = {
  id: number;
  name?: string;
  /** Route reference such as `0854`; many routes carry only this, no name. */
  ref?: string;
  /** Route level: `INT`, `NAT`, `REG`, or `LOC`. */
  group?: string;
  /** Rendered marker id, e.g. `osmc_REG_white_black-bar` or `kct_NAT_red-major`. */
  symbol_id?: string;
};

/** One clipped route geometry from `list/segments`, in EPSG:3857 metres. */
export type WaymarkedTrailSegment = {
  id?: number;
  geometry?:
    | { type: "LineString"; coordinates: [number, number][] }
    | { type: "MultiLineString"; coordinates: [number, number][][] };
};

const bboxQuery = (bbox: MercatorBbox) =>
  [bbox.west, bbox.south, bbox.east, bbox.north].map((value) => value.toFixed(2)).join(",");

/** Fetches one JSON document. Throws on a failed or non-JSON response. */
const fetchJson = async <T>(url: URL): Promise<T> => {
  const response = await fetch(url, {
    headers: {
      accept: "application/json",
      "user-agent": "trails-chat/0.1 (OSM hiking map demo)",
    },
    signal: AbortSignal.timeout(TRAILS_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`Waymarked Trails request failed (${response.status}).`);
  }

  const contentType = response.headers.get("content-type") ?? "";

  // The API reports errors as HTML or as JSON with an `error` message.
  if (!contentType.includes("json")) {
    throw new Error(`Waymarked Trails returned an unexpected ${contentType || "empty"} response.`);
  }

  const payload = await response.json<T & { error?: string }>();

  if (payload.error) {
    throw new Error(`Waymarked Trails returned an error: ${payload.error}`);
  }

  return payload;
};

/** Lists the hiking routes touching a bbox, without their geometry. */
export const fetchRoutesByArea = async (
  bbox: MercatorBbox,
  endpoint = DEFAULT_TRAILS_ENDPOINT,
): Promise<WaymarkedTrailRoute[]> => {
  const url = new URL("/api/v1/list/by_area", endpoint);
  url.searchParams.set("bbox", bboxQuery(bbox));
  url.searchParams.set("limit", String(MAX_ROUTES_PER_QUERY));

  const payload = await fetchJson<{ results?: WaymarkedTrailRoute[] }>(url);

  if (!Array.isArray(payload.results)) {
    throw new Error("Waymarked Trails route list did not include a results array.");
  }

  return payload.results.filter((route) => Number.isInteger(route.id));
};

/** Fetches the listed routes' geometry clipped to the same bbox. */
export const fetchRouteSegments = async (
  bbox: MercatorBbox,
  relationIds: number[],
  endpoint = DEFAULT_TRAILS_ENDPOINT,
): Promise<WaymarkedTrailSegment[]> => {
  const url = new URL("/api/v1/list/segments", endpoint);
  url.searchParams.set("bbox", bboxQuery(bbox));
  url.searchParams.set("relations", relationIds.join(","));

  const payload = await fetchJson<{ features?: WaymarkedTrailSegment[] }>(url);

  if (!Array.isArray(payload.features)) {
    throw new Error("Waymarked Trails segments did not include a features array.");
  }

  return payload.features;
};
