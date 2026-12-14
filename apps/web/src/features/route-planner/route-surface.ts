/**
 * Classifies the OSM way tags BRouter returns per route segment into a few
 * terrain types, then turns those segments into distance ranges along the
 * routed line. Distances use the same router-total scaling as the elevation
 * profile, so the surface line and the chart share one x-axis.
 */

import type {
  RouteSurfaceSection,
  RouteTerrainType,
} from "~/features/route-planner/worker/contract";
import { ROUTE_TERRAIN_TYPES } from "~/features/route-planner/worker/contract";

/** OSM surface values that mean an asphalt surface. */
const ASPHALT_SURFACES = new Set(["asphalt", "chipseal"]);

/** Man-made paved surfaces other than asphalt. */
const PAVED_SURFACES = new Set([
  "paved",
  "concrete",
  "concrete:plates",
  "concrete:lanes",
  "paving_stones",
  "sett",
  "cobblestone",
  "metal",
  "wood",
  "bricks",
  "tiles",
]);

/** Highway classes that imply a paved surface when no surface tag is set. */
const PAVED_HIGHWAYS = new Set([
  "motorway",
  "trunk",
  "primary",
  "secondary",
  "tertiary",
  "unclassified",
  "residential",
  "living_street",
  "service",
  "road",
  "pedestrian",
  "footway",
  "cycleway",
]);

/** Highway classes that imply natural ground when no surface tag is set. */
const NATURAL_HIGHWAYS = new Set(["path", "track", "bridleway", "steps"]);

const WAY_TAG_SEPARATOR = /\s+/u;

const parseWayTags = (wayTags: string): Map<string, string> => {
  const tags = new Map<string, string>();

  for (const token of wayTags.trim().split(WAY_TAG_SEPARATOR)) {
    const separator = token.indexOf("=");

    if (separator > 0) {
      tags.set(token.slice(0, separator).toLowerCase(), token.slice(separator + 1).toLowerCase());
    }
  }

  return tags;
};

/** Maps one `WayTags` string from BRouter to the terrain bucket it belongs in. */
export const classifyRouteSurface = (wayTags: string): RouteTerrainType => {
  const tags = parseWayTags(wayTags);
  const surface = tags.get("surface");

  if (surface !== undefined && ASPHALT_SURFACES.has(surface)) {
    return "asphalt";
  }

  if (surface !== undefined && PAVED_SURFACES.has(surface)) {
    return "paved";
  }

  if (surface !== undefined && surface !== "unknown") {
    return "natural";
  }

  const tracktype = tags.get("tracktype");

  if (tracktype === "grade1") {
    return "paved";
  }

  if (tracktype !== undefined) {
    return "natural";
  }

  const highway = tags.get("highway");

  if (highway !== undefined && PAVED_HIGHWAYS.has(highway)) {
    return "paved";
  }

  if (highway !== undefined && NATURAL_HIGHWAYS.has(highway)) {
    return "natural";
  }

  return "unknown";
};

/** One BRouter way segment as the surface builder reads it. */
type SurfaceSegment = {
  lengthMeters: number;
  wayTags: string;
};

/**
 * Builds ordered distance ranges along the route. Adjacent segments in the same
 * bucket are merged so the stored list stays small, and segment lengths are
 * scaled to the router's total distance when the two differ.
 */
export const buildRouteSurfaces = (
  segments: readonly SurfaceSegment[],
  totalDistanceMeters: number,
): RouteSurfaceSection[] => {
  if (!Number.isFinite(totalDistanceMeters) || totalDistanceMeters <= 0) {
    return [];
  }

  const usable = segments.filter(
    (segment) => Number.isFinite(segment.lengthMeters) && segment.lengthMeters > 0,
  );
  const rawTotal = usable.reduce((sum, segment) => sum + segment.lengthMeters, 0);

  if (rawTotal <= 0) {
    return [];
  }

  const scale = totalDistanceMeters / rawTotal;
  const sections: RouteSurfaceSection[] = [];
  let cursor = 0;

  for (const segment of usable) {
    const startMeters = Math.min(cursor * scale, totalDistanceMeters);
    cursor += segment.lengthMeters;
    const endMeters = Math.min(cursor * scale, totalDistanceMeters);

    if (endMeters <= startMeters) {
      continue;
    }

    const type = classifyRouteSurface(segment.wayTags);
    const previous = sections.at(-1);

    if (previous && previous.type === type) {
      previous.endMeters = endMeters;
    } else {
      sections.push({ type, startMeters, endMeters });
    }
  }

  return sections;
};

/** Finds the terrain section covering a distance along the route. */
export const surfaceAtDistance = (
  sections: readonly RouteSurfaceSection[],
  distanceMeters: number,
): RouteSurfaceSection | null => {
  const first = sections[0];
  const last = sections.at(-1);

  if (!first || !last || !Number.isFinite(distanceMeters)) {
    return null;
  }

  if (distanceMeters <= first.startMeters) {
    return first;
  }

  if (distanceMeters >= last.endMeters) {
    return last;
  }

  let low = 0;
  let high = sections.length - 1;

  while (low < high) {
    const middle = Math.ceil((low + high) / 2);

    if ((sections[middle]?.startMeters ?? 0) <= distanceMeters) {
      low = middle;
    } else {
      high = middle - 1;
    }
  }

  return sections[low] ?? first;
};

/** One terrain type's total length and share of the route. */
export type RouteSurfaceSummary = {
  type: RouteTerrainType;
  lengthMeters: number;
  share: number;
};

/** Totals the route's surface sections per terrain type in a fixed display order. */
export const summarizeRouteSurfaces = (
  sections: readonly RouteSurfaceSection[],
): RouteSurfaceSummary[] => {
  const totals = new Map<RouteTerrainType, number>();
  let totalLength = 0;

  for (const section of sections) {
    const length = Math.max(0, section.endMeters - section.startMeters);

    if (length === 0) {
      continue;
    }

    totals.set(section.type, (totals.get(section.type) ?? 0) + length);
    totalLength += length;
  }

  if (totalLength <= 0) {
    return [];
  }

  return ROUTE_TERRAIN_TYPES.flatMap((type) => {
    const lengthMeters = totals.get(type);

    return lengthMeters === undefined
      ? []
      : [{ type, lengthMeters, share: lengthMeters / totalLength }];
  });
};
