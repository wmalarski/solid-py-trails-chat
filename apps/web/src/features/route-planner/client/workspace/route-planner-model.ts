/**
 * Pure route-planner state and point helpers. The context, the map, and the
 * panel all share these functions so list order and line order cannot drift
 * apart.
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

/** Where a new point joins the visiting order. */
export type RoutePointPlacement = "start" | "end";

/** The slice of the planner a map popup needs to add and inspect points. */
export type RoutePointTarget = {
  addPoint: (point: NewRoutePoint, placement?: RoutePointPlacement) => void;
  hasPoint: (key: string) => boolean;
  canAdd: () => boolean;
};

/** Adds a point at the chosen end unless the same place is already in the route. */
export const addRoutePoint = (
  points: readonly RoutePoint[],
  point: RoutePoint,
  placement: RoutePointPlacement = "end",
): RoutePoint[] => {
  if (points.some((existing) => existing.key === point.key)) {
    return [...points];
  }

  return placement === "start" ? [point, ...points] : [...points, point];
};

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

/** A whole-metre distance below a kilometre, one decimal above it. */
export const formatRouteDistance = (distanceMeters: number): string =>
  distanceMeters < 1000
    ? `${Math.round(distanceMeters)} m`
    : `${(distanceMeters / 1000).toFixed(1)} km`;

/** Elevation totals are whole metres; a missing router total reads as an em dash. */
export const formatRouteElevation = (elevationMeters: number | null): string =>
  elevationMeters === null ? "—" : `${Math.round(elevationMeters)} m`;

/**
 * Reduces a profile to a bounded number of evenly spaced samples so the SVG
 * path stays small regardless of how many positions the router returned. The
 * last point is always kept, so the chart ends at the route end.
 */
export const sampleRouteProfile = <Point>(
  profile: readonly Point[],
  maxPoints: number,
): Point[] => {
  if (maxPoints < 2 || profile.length <= maxPoints) {
    return [...profile];
  }

  const step = (profile.length - 1) / (maxPoints - 1);
  const sampled: Point[] = [];

  for (let index = 0; index < maxPoints - 1; index += 1) {
    const point = profile[Math.round(index * step)];

    if (point !== undefined) {
      sampled.push(point);
    }
  }

  const last = profile.at(-1);

  if (last !== undefined) {
    sampled.push(last);
  }

  return sampled;
};
