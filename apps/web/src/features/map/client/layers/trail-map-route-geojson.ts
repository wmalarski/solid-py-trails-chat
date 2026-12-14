/**
 * Turns planner route points into the GeoJSON the map's route source reads.
 * Drawing policy lives in the map slice; the route planner owns the points.
 */

import type { NewRoutePoint } from "~/features/route-planner/client/workspace/route-planner-model";

/** A route's stops plus the routed line that replaces the straight preview. */
export type RouteLine = {
  points: readonly NewRoutePoint[];
  coordinates?: readonly (readonly [number, number, number | null])[] | null;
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

/** Drops the elevation dimension; MapLibre draws the horizontal shape only. */
const lineCoordinates = (line: RouteLine): [number, number][] =>
  line.coordinates && line.coordinates.length > 1
    ? line.coordinates.map(([longitude, latitude]) => [longitude, latitude])
    : line.points.map((point) => [...point.coordinates] as [number, number]);

const lineFeature = (
  line: RouteLine,
): {
  type: "Feature";
  properties: { kind: "line" };
  geometry: { type: "LineString"; coordinates: [number, number][] };
} => ({
  type: "Feature",
  properties: { kind: "line" },
  geometry: {
    type: "LineString",
    coordinates: lineCoordinates(line),
  },
});

const pointFeature = (
  point: NewRoutePoint,
  order: number,
): {
  type: "Feature";
  properties: { kind: "point"; order: number; name: string };
  geometry: { type: "Point"; coordinates: [number, number] };
} => ({
  type: "Feature",
  properties: { kind: "point", order, name: point.name },
  geometry: { type: "Point", coordinates: [...point.coordinates] },
});

/** Builds the GeoJSON the map line and marker layers read for the edited draft. */
export const routeFeatureCollection = (
  points: readonly NewRoutePoint[],
  coordinates?: RouteLine["coordinates"],
): RouteFeatureCollection => {
  const features: RouteFeatureCollection["features"] = [];
  const line: RouteLine = { points, coordinates };

  if (points.length > 1) {
    features.push(lineFeature(line));
  }

  for (const [index, point] of points.entries()) {
    features.push(pointFeature(point, index + 1));
  }

  return { type: "FeatureCollection", features };
};

type RouteHoverFeatureCollection = {
  type: "FeatureCollection";
  features: {
    type: "Feature";
    properties: { kind: "hover" };
    geometry: { type: "Point"; coordinates: [number, number] };
  }[];
};

/** One point marker for the elevation-chart hover position, or an empty collection. */
export const routeHoverFeatureCollection = (
  coordinates: readonly [number, number] | null,
): RouteHoverFeatureCollection => ({
  type: "FeatureCollection",
  features: coordinates
    ? [
        {
          type: "Feature",
          properties: { kind: "hover" },
          geometry: { type: "Point", coordinates: [coordinates[0], coordinates[1]] },
        },
      ]
    : [],
});

/**
 * Builds line and numbered stop features for routes shown as context: the
 * chat's selected routes and the library's visible routes. Each route numbers
 * its own stops from one, matching the planner draft.
 */
export const routesFeatureCollection = (routes: readonly RouteLine[]): RouteFeatureCollection => {
  const features: RouteFeatureCollection["features"] = [];

  for (const route of routes) {
    if (route.points.length > 1) {
      features.push(lineFeature(route));
    }

    for (const [index, point] of route.points.entries()) {
      features.push(pointFeature(point, index + 1));
    }
  }

  return { type: "FeatureCollection", features };
};
