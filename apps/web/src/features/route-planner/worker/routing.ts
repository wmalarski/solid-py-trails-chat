/**
 * Turns a router answer into the routed line the planner stores and draws.
 *
 * The router's own smoothed ascent is authoritative when present; the descent
 * then follows from the elevation difference along the line, so the stored
 * totals agree with each other. Without router totals the geometry supplies a
 * filtered estimate.
 */

import {
  elevationStats,
  lineDistanceMeters,
  simplifyRoutePositions,
} from "~/features/route-planner/route-geometry";
import { buildRouteSurfaces } from "~/features/route-planner/route-surface";
import type { BrouterRoute } from "~/integrations/brouter/client";
import { fetchBrouterRoute } from "~/integrations/brouter/client";

import type { RouteGeometry, RoutePreviewInput } from "./contract";
import { MAX_ROUTE_GEOMETRY_POINTS } from "./contract";

const hasElevation = (coordinates: BrouterRoute["coordinates"]): boolean =>
  coordinates.some((position) => position[2] !== null);

const netElevationChange = (coordinates: BrouterRoute["coordinates"]): number | null => {
  const elevations = coordinates.flatMap((position) => (position[2] === null ? [] : [position[2]]));
  const first = elevations[0];
  const last = elevations.at(-1);

  return first === undefined || last === undefined ? null : last - first;
};

/** Normalizes one router answer, or returns `null` when it is unusable. */
export const toRouteGeometry = (route: BrouterRoute): RouteGeometry | null => {
  if (route.coordinates.length < 2) {
    return null;
  }

  const withElevation = hasElevation(route.coordinates);
  const stats = withElevation ? elevationStats(route.coordinates) : null;
  const distanceMeters = route.distanceMeters ?? lineDistanceMeters(route.coordinates);
  let ascentMeters = route.ascentMeters ?? stats?.ascentMeters ?? null;
  let descentMeters = stats?.descentMeters ?? null;

  if (ascentMeters !== null) {
    const netChange = netElevationChange(route.coordinates);

    if (netChange !== null) {
      // Total gain minus total loss equals the net change along the route.
      descentMeters = Math.max(0, ascentMeters - netChange);
    }
  }

  if (!withElevation) {
    ascentMeters = null;
    descentMeters = null;
  }

  return {
    coordinates: simplifyRoutePositions(route.coordinates, undefined, MAX_ROUTE_GEOMETRY_POINTS),
    distanceMeters,
    ascentMeters,
    descentMeters,
    surfaces: buildRouteSurfaces(route.segments ?? [], distanceMeters),
  };
};

/** Fetches and normalizes a preview through the configured routing service. */
export const buildRoutePreview = async (
  input: RoutePreviewInput,
  options: { endpoint?: string; profile?: string },
): Promise<RouteGeometry | null> =>
  toRouteGeometry(
    await fetchBrouterRoute({
      waypoints: input.waypoints,
      endpoint: options.endpoint,
      profile: options.profile,
    }),
  );
