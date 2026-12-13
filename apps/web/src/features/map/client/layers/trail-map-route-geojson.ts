/**
 * Turns planner route points into the GeoJSON the map's route source reads.
 * Drawing policy lives in the map slice; the route planner owns the points.
 */

import type { NewRoutePoint } from "~/features/route-planner/client/workspace/route-planner-model";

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

const lineFeature = (
  points: readonly NewRoutePoint[],
): {
  type: "Feature";
  properties: { kind: "line" };
  geometry: { type: "LineString"; coordinates: [number, number][] };
} => ({
  type: "Feature",
  properties: { kind: "line" },
  geometry: {
    type: "LineString",
    coordinates: points.map((point) => [...point.coordinates] as [number, number]),
  },
});

/** Builds the GeoJSON the map line and marker layers read for the edited draft. */
export const routeFeatureCollection = (
  points: readonly NewRoutePoint[],
): RouteFeatureCollection => {
  const features: RouteFeatureCollection["features"] = [];

  if (points.length > 1) {
    features.push(lineFeature(points));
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

/**
 * Builds line features for routes shown as context rather than edited: the
 * chat's selected routes and the library's visible routes. Stop markers stay
 * with the planner draft so several routes cannot stack numbered labels.
 */
export const routeLinesFeatureCollection = (
  routes: readonly (readonly NewRoutePoint[])[],
): RouteFeatureCollection => {
  const features: RouteFeatureCollection["features"] = [];

  for (const points of routes) {
    if (points.length > 1) {
      features.push(lineFeature(points));
    }
  }

  return { type: "FeatureCollection", features };
};
