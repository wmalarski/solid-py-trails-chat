/**
 * Pure geometry and elevation math shared by the routing handler, the stored
 * route schema, and the client's elevation profile.
 *
 * Positions are `[longitude, latitude, elevationMetres | null]`, matching the
 * GeoJSON axis order; distances are metres on a spherical Earth.
 */

import type { RouteGeometry } from "~/features/route-planner/worker/contract";

/** Mean Earth radius in metres, matching the WGS84 spherical approximation. */
const EARTH_RADIUS_METERS = 6_371_008.8;

/** Horizontal tolerance for simplifying a routed line before it is stored. */
const DEFAULT_SIMPLIFY_TOLERANCE_METERS = 5;

/** Elevation change below this is treated as DEM noise by the fallback sum. */
const ELEVATION_HYSTERESIS_METERS = 2;

export type RoutePosition = RouteGeometry["coordinates"][number];

export type RouteProfilePoint = {
  distanceMeters: number;
  elevationMeters: number;
};

export type RouteElevationStats = {
  ascentMeters: number;
  descentMeters: number;
  minElevationMeters: number;
  maxElevationMeters: number;
};

const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

/** Great-circle distance between two positions, ignoring elevation. */
export const coordinateDistanceMeters = (
  [fromLongitude, fromLatitude]: RoutePosition,
  [toLongitude, toLatitude]: RoutePosition,
): number => {
  const fromLatitudeRad = toRadians(fromLatitude);
  const toLatitudeRad = toRadians(toLatitude);
  const latitudeDelta = toLatitudeRad - fromLatitudeRad;
  const longitudeDelta = toRadians(toLongitude - fromLongitude);
  const haversine =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(fromLatitudeRad) * Math.cos(toLatitudeRad) * Math.sin(longitudeDelta / 2) ** 2;

  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(haversine)));
};

/** Cumulative distance along a line, starting at zero. */
export const cumulativeDistances = (positions: readonly RoutePosition[]): number[] => {
  const distances: number[] = [];
  let total = 0;

  for (const [index, position] of positions.entries()) {
    if (index > 0) {
      const previous = positions[index - 1];

      if (previous) {
        total += coordinateDistanceMeters(previous, position);
      }
    }

    distances.push(total);
  }

  return distances;
};

/** Total horizontal length of a line in metres. */
export const lineDistanceMeters = (positions: readonly RoutePosition[]): number => {
  const distances = cumulativeDistances(positions);
  return distances.at(-1) ?? 0;
};

/**
 * Builds the elevation profile the chart draws. Distances are scaled to the
 * router's total when supplied, so the axis matches the stored distance even
 * though the line was simplified.
 */
export const elevationProfile = (
  positions: readonly RoutePosition[],
  totalDistanceMeters?: number,
): RouteProfilePoint[] => {
  const distances = cumulativeDistances(positions);
  const lastDistance = distances.at(-1) ?? 0;
  const scale =
    totalDistanceMeters !== undefined && totalDistanceMeters > 0 && lastDistance > 0
      ? totalDistanceMeters / lastDistance
      : 1;
  const profile: RouteProfilePoint[] = [];

  for (const [index, position] of positions.entries()) {
    const elevation = position[2];

    if (elevation !== null) {
      profile.push({
        distanceMeters: (distances[index] ?? 0) * scale,
        elevationMeters: elevation,
      });
    }
  }

  return profile;
};

/** Interpolates the profile elevation at a distance, clamping to its ends. */
export const elevationAtDistance = (
  profile: readonly RouteProfilePoint[],
  distanceMeters: number,
): number | null => {
  const first = profile[0];

  if (!first || !Number.isFinite(distanceMeters)) {
    return null;
  }

  const last = profile.at(-1) ?? first;

  if (distanceMeters <= first.distanceMeters) {
    return first.elevationMeters;
  }

  if (distanceMeters >= last.distanceMeters) {
    return last.elevationMeters;
  }

  let low = 1;
  let high = profile.length - 1;

  while (low < high) {
    const middle = Math.floor((low + high) / 2);

    if ((profile[middle]?.distanceMeters ?? 0) < distanceMeters) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }

  const end = profile[low] ?? last;
  const start = profile[low - 1] ?? first;
  const span = end.distanceMeters - start.distanceMeters;
  const progress = span > 0 ? (distanceMeters - start.distanceMeters) / span : 0;

  return start.elevationMeters + (end.elevationMeters - start.elevationMeters) * progress;
};

/** Finds the position at a horizontal distance along a routed line. */
export type RoutePositionLocator = (distanceMeters: number) => RoutePosition | null;

/**
 * Builds a reusable lookup for the coordinate at a distance along the line.
 * Cumulative distances are computed once, so pointer moves over the elevation
 * chart do not walk the whole route on every event. Distances use the same
 * router-total scaling as {@link elevationProfile}, and values outside the
 * route clamp to its start or end.
 */
export const createRoutePositionLocator = (
  positions: readonly RoutePosition[],
  totalDistanceMeters?: number,
): RoutePositionLocator => {
  const first = positions[0];

  if (!first) {
    return () => null;
  }

  const distances = cumulativeDistances(positions);
  const lineDistance = distances.at(-1) ?? 0;
  const scale =
    totalDistanceMeters !== undefined && totalDistanceMeters > 0 && lineDistance > 0
      ? totalDistanceMeters / lineDistance
      : 1;
  const maxDistance =
    totalDistanceMeters !== undefined && totalDistanceMeters > 0
      ? totalDistanceMeters
      : lineDistance * scale;

  return (distanceMeters) => {
    if (!Number.isFinite(distanceMeters)) {
      return null;
    }

    if (positions.length === 1 || lineDistance <= 0) {
      return [...first];
    }

    const targetDistance = Math.min(Math.max(distanceMeters, 0), maxDistance);
    const targetLineDistance = targetDistance / scale;
    let low = 1;
    let high = distances.length - 1;

    while (low < high) {
      const middle = Math.floor((low + high) / 2);

      if ((distances[middle] ?? 0) < targetLineDistance) {
        low = middle + 1;
      } else {
        high = middle;
      }
    }

    const upperIndex = low;
    const startIndex = upperIndex - 1;
    const start = positions[startIndex] ?? first;
    const end = positions[upperIndex] ?? start;
    const startDistance = distances[startIndex] ?? 0;
    const endDistance = distances[upperIndex] ?? startDistance;
    const span = endDistance - startDistance;
    const progress = span > 0 ? (targetLineDistance - startDistance) / span : 0;
    const startElevation = start[2];
    const endElevation = end[2];
    const elevation =
      startElevation === null || endElevation === null
        ? (startElevation ?? endElevation)
        : startElevation + (endElevation - startElevation) * progress;

    return [
      start[0] + (end[0] - start[0]) * progress,
      start[1] + (end[1] - start[1]) * progress,
      elevation,
    ];
  };
};

/**
 * Fallback elevation totals from the geometry itself. The router's own
 * smoothed ascent is preferred when available; this keeps a short reversal
 * from being counted as two climbs by ignoring changes under the hysteresis.
 */
export const elevationStats = (positions: readonly RoutePosition[]): RouteElevationStats | null => {
  const elevations = positions.flatMap((position) => (position[2] === null ? [] : [position[2]]));

  if (elevations.length < 2) {
    return null;
  }

  let reference = elevations[0] ?? 0;
  let ascentMeters = 0;
  let descentMeters = 0;

  for (const elevation of elevations.slice(1)) {
    const delta = elevation - reference;

    // Only book a move once the line has left the last pivot by more than the
    // noise threshold; smaller wiggles stay pending against that pivot.
    if (delta >= ELEVATION_HYSTERESIS_METERS) {
      ascentMeters += delta;
      reference = elevation;
    } else if (delta <= -ELEVATION_HYSTERESIS_METERS) {
      descentMeters -= delta;
      reference = elevation;
    }
  }

  return {
    ascentMeters,
    descentMeters,
    minElevationMeters: Math.min(...elevations),
    maxElevationMeters: Math.max(...elevations),
  };
};

const metersPerDegreeLongitude = (latitude: number) =>
  EARTH_RADIUS_METERS * Math.cos(toRadians(latitude)) * (Math.PI / 180);

const METERS_PER_DEGREE_LATITUDE = EARTH_RADIUS_METERS * (Math.PI / 180);

const perpendicularDistanceMeters = (
  point: RoutePosition,
  start: RoutePosition,
  end: RoutePosition,
  longitudeScale: number,
): number => {
  const endX = (end[0] - start[0]) * longitudeScale;
  const endY = (end[1] - start[1]) * METERS_PER_DEGREE_LATITUDE;
  const pointX = (point[0] - start[0]) * longitudeScale;
  const pointY = (point[1] - start[1]) * METERS_PER_DEGREE_LATITUDE;
  const lengthSquared = endX ** 2 + endY ** 2;

  if (lengthSquared <= Number.EPSILON) {
    return Math.hypot(pointX, pointY);
  }

  const t = Math.max(0, Math.min(1, (pointX * endX + pointY * endY) / lengthSquared));
  const projectedX = t * endX;
  const projectedY = t * endY;

  return Math.hypot(pointX - projectedX, pointY - projectedY);
};

type FarthestPoint = {
  index: number;
  distanceMeters: number;
};

/** The interior position that deviates most from the first-to-last chord. */
const farthestPointBetween = (
  positions: readonly RoutePosition[],
  firstIndex: number,
  lastIndex: number,
): FarthestPoint => {
  const first = positions[firstIndex];
  const last = positions[lastIndex];

  if (!first || !last) {
    return { index: -1, distanceMeters: 0 };
  }

  const longitudeScale = metersPerDegreeLongitude((first[1] + last[1]) / 2);
  let farthest: FarthestPoint = { index: -1, distanceMeters: 0 };

  for (let index = firstIndex + 1; index < lastIndex; index += 1) {
    const candidate = positions[index];

    if (!candidate) {
      continue;
    }

    const distanceMeters = perpendicularDistanceMeters(candidate, first, last, longitudeScale);

    if (distanceMeters > farthest.distanceMeters) {
      farthest = { index, distanceMeters };
    }
  }

  return farthest;
};

/** Ramer-Douglas-Peucker on the horizontal plane, keeping original positions. */
const douglasPeucker = (
  positions: readonly RoutePosition[],
  toleranceMeters: number,
): RoutePosition[] => {
  const count = positions.length;

  if (count <= 2) {
    return positions.map((position) => [...position] as RoutePosition);
  }

  const keep = new Uint8Array(count);
  keep[0] = 1;
  keep[count - 1] = 1;
  const stack: [number, number][] = [[0, count - 1]];

  while (stack.length > 0) {
    const range = stack.pop();

    if (!range) {
      continue;
    }

    const [firstIndex, lastIndex] = range;
    const farthest = farthestPointBetween(positions, firstIndex, lastIndex);

    if (farthest.index !== -1 && farthest.distanceMeters > toleranceMeters) {
      keep[farthest.index] = 1;
      stack.push([firstIndex, farthest.index], [farthest.index, lastIndex]);
    }
  }

  const simplified: RoutePosition[] = [];

  for (const [index, position] of positions.entries()) {
    if (keep[index]) {
      simplified.push([...position] as RoutePosition);
    }
  }

  return simplified;
};

/**
 * Drops nearly-collinear positions from a routed line so stored payloads stay
 * small without changing the drawn shape. The tolerance doubles only when a
 * pathological line still exceeds `maxPositions`.
 */
export const simplifyRoutePositions = (
  positions: readonly RoutePosition[],
  toleranceMeters = DEFAULT_SIMPLIFY_TOLERANCE_METERS,
  maxPositions?: number,
): RoutePosition[] => {
  let tolerance = toleranceMeters;
  let simplified = douglasPeucker(positions, tolerance);

  while (maxPositions !== undefined && simplified.length > maxPositions && positions.length > 2) {
    tolerance *= 2;
    simplified = douglasPeucker(positions, tolerance);
  }

  return simplified;
};
