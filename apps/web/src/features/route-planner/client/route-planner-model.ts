/**
 * Pure route-planner state and GeoJSON helpers. The context, the map layers,
 * and the panel all share these functions so list order and line order cannot
 * drift apart.
 */

type RoutePointKind = "place" | "endpoint" | "custom";

/** A point as the map adds it, before the planner assigns an instance id. */
export type NewRoutePoint = {
  /** Stable identity for the underlying marker or coordinate; used to dedupe. */
  key: string;
  name: string;
  detail: string | null;
  kind: RoutePointKind;
  /** `[longitude, latitude]`, matching GeoJSON axis order. */
  coordinates: [number, number];
};

/** A point in the planner list. `id` is unique even if a point is re-added. */
export type RoutePoint = NewRoutePoint & { id: string };

/** The slice of the planner a map popup needs to add and inspect points. */
export type RoutePointTarget = {
  addPoint: (point: NewRoutePoint) => void;
  hasPoint: (key: string) => boolean;
};

/** Appends a point unless the same underlying place is already in the route. */
export const addRoutePoint = (points: readonly RoutePoint[], point: RoutePoint): RoutePoint[] =>
  points.some((existing) => existing.key === point.key) ? [...points] : [...points, point];

/** Removes the point with the given instance id. */
export const removeRoutePoint = (points: readonly RoutePoint[], id: string): RoutePoint[] =>
  points.filter((point) => point.id !== id);

/** Moves one list entry to another position, preserving every other entry. */
export const moveRoutePoint = (
  points: readonly RoutePoint[],
  from: number,
  to: number,
): RoutePoint[] => {
  if (from === to || from < 0 || to < 0 || from >= points.length || to >= points.length) {
    return [...points];
  }

  const next = [...points];
  const [moved] = next.splice(from, 1);

  if (moved) {
    next.splice(to, 0, moved);
  }

  return next;
};

/** Reverses the visiting order. */
export const reverseRoutePoints = (points: readonly RoutePoint[]): RoutePoint[] =>
  points.toReversed();

/** Formats a coordinate for the panel and the arbitrary-point popup. */
export const formatRouteCoordinate = ([longitude, latitude]: [number, number]): string => {
  const northSouth = latitude >= 0 ? "N" : "S";
  const eastWest = longitude >= 0 ? "E" : "W";

  return `${Math.abs(latitude).toFixed(5)}° ${northSouth}, ${Math.abs(longitude).toFixed(5)}° ${eastWest}`;
};

export type RouteFeatureCollection = {
  type: "FeatureCollection";
  features: (
    | {
        type: "Feature";
        properties: { kind: "line" };
        geometry: { type: "LineString"; coordinates: [number, number][] };
      }
    | {
        type: "Feature";
        properties: { kind: "point"; order: number; name: string };
        geometry: { type: "Point"; coordinates: [number, number] };
      }
  )[];
};

/** Builds the GeoJSON the map line and marker layers read. */
export const routeFeatureCollection = (points: readonly RoutePoint[]): RouteFeatureCollection => {
  const features: RouteFeatureCollection["features"] = [];

  if (points.length > 1) {
    features.push({
      type: "Feature",
      properties: { kind: "line" },
      geometry: {
        type: "LineString",
        coordinates: points.map((point) => [...point.coordinates] as [number, number]),
      },
    });
  }

  for (const [index, point] of points.entries()) {
    features.push({
      type: "Feature",
      properties: { kind: "point", order: index + 1, name: point.name },
      geometry: { type: "Point", coordinates: [...point.coordinates] },
    });
  }

  return { type: "FeatureCollection", features };
};
