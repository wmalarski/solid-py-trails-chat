import type { NewRoutePoint } from "./route-planner-model";

/**
 * The planned route is shareable: the full point list lives in the page's
 * `route` search param as a compact JSON array. Parsing and writing stay pure
 * so they can be tested without a DOM; the provider owns the one history call.
 */
const ROUTE_PARAM = "route";
const COORDINATE_DECIMALS = 5;

/**
 * Field order for each serialized point. The instance `id` is deliberately
 * omitted: it is assigned by the provider and has no meaning across sessions.
 */
type SerializedRoutePoint = [
  longitude: number,
  latitude: number,
  kind: NewRoutePoint["kind"],
  key: string,
  name: string,
  detail: string | null,
];

const roundTo = (value: number, decimals: number) => {
  const factor = 10 ** decimals;

  return Math.round(value * factor) / factor;
};

const serializeRoutePoint = (point: NewRoutePoint): SerializedRoutePoint => [
  roundTo(point.coordinates[0], COORDINATE_DECIMALS),
  roundTo(point.coordinates[1], COORDINATE_DECIMALS),
  point.kind,
  point.key,
  point.name,
  point.detail,
];

const isCoordinate = (value: unknown, limit: number): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= -limit && value <= limit;

const isKind = (value: unknown): value is NewRoutePoint["kind"] =>
  value === "place" || value === "endpoint" || value === "custom";

/** Rejects a malformed entry instead of letting it reach the map layers. */
const parseRoutePoint = (value: unknown): NewRoutePoint | null => {
  if (!Array.isArray(value) || value.length !== 6) {
    return null;
  }

  const fields: unknown[] = value;
  const [longitude, latitude, kind, key, name, detail] = fields;

  if (!isCoordinate(longitude, 180) || !isCoordinate(latitude, 90)) {
    return null;
  }

  if (!isKind(kind) || typeof key !== "string" || key === "" || typeof name !== "string") {
    return null;
  }

  if (detail !== null && typeof detail !== "string") {
    return null;
  }

  return { key, name, detail, kind, coordinates: [longitude, latitude] };
};

/**
 * Reads the route from a search string. Missing, unparsable, or invalid entries
 * are dropped, and duplicate keys keep the first point, matching the planner's
 * own de-duplication rule.
 */
export const parseRoutePoints = (search: string): NewRoutePoint[] => {
  const raw = new URLSearchParams(search).get(ROUTE_PARAM);

  if (raw === null || raw.trim() === "") {
    return [];
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }

  if (!Array.isArray(parsed)) {
    return [];
  }

  const points: NewRoutePoint[] = [];
  const seenKeys = new Set<string>();

  for (const entry of parsed) {
    const point = parseRoutePoint(entry);

    if (point === null || seenKeys.has(point.key)) {
      continue;
    }

    seenKeys.add(point.key);
    points.push(point);
  }

  return points;
};

/**
 * Copies a URL and writes the route into it, leaving every other param alone.
 * An empty route removes the param so the default page URL stays clean.
 */
export const withRoutePoints = (url: URL, points: readonly NewRoutePoint[]): URL => {
  const next = new URL(url);

  if (points.length === 0) {
    next.searchParams.delete(ROUTE_PARAM);
    return next;
  }

  next.searchParams.set(
    ROUTE_PARAM,
    JSON.stringify(points.map((point) => serializeRoutePoint(point))),
  );

  return next;
};
