import type { OverpassPoint, OverpassResponse } from "~/integrations/overpass/client";
import { fetchOverpass } from "~/integrations/overpass/client";

import type { TrailBbox, TrailCollection, TrailFeature } from "./contract";

const isFiniteCoordinate = (value: number, limit: number) =>
  Number.isFinite(value) && Math.abs(value) <= limit;

/** Every marked hiking route touching the box, with full way geometry. */
export const overpassQuery = (bbox: TrailBbox) => {
  const box = [bbox.south, bbox.west, bbox.north, bbox.east]
    .map((value) => value.toFixed(5))
    .join(",");

  return `[out:json][timeout:25];(
relation["route"="hiking"](${box});
way["route"="hiking"](${box});
);out geom;`;
};

const geometryToLine = (geometry: OverpassPoint[] | undefined): [number, number][] | null => {
  if (!geometry || geometry.length < 2) {
    return null;
  }

  const line: [number, number][] = [];

  for (const point of geometry) {
    if (!isFiniteCoordinate(point.lon, 180) || !isFiniteCoordinate(point.lat, 85.05112878)) {
      continue;
    }

    line.push([point.lon, point.lat]);
  }

  return line.length >= 2 ? line : null;
};

const featureProperties = (tags: Record<string, string> = {}) => ({
  name: tags.name ?? null,
  network: tags.network ?? null,
  colour: tags.colour ?? null,
  osmcSymbol: tags.osmc_symbol ?? null,
  distanceKm: tags.distance ?? null,
});

type OverpassElement = NonNullable<OverpassResponse["elements"]>[number];

const relationLines = (element: OverpassElement): [number, number][][] => {
  const lines: [number, number][][] = [];

  for (const member of element.members ?? []) {
    if (member.type !== "way") {
      continue;
    }

    const line = geometryToLine(member.geometry);
    if (line) {
      lines.push(line);
    }
  }

  return lines;
};

const elementLines = (element: OverpassElement): [number, number][][] => {
  if (element.type === "relation") {
    return relationLines(element);
  }

  const line = geometryToLine(element.geometry);
  return line ? [line] : [];
};

/** Converts Overpass relation/way output into the GeoJSON the map draws. */
export const overpassToTrailCollection = (payload: OverpassResponse): TrailCollection => {
  const features: TrailFeature[] = [];

  for (const element of payload.elements ?? []) {
    const lines = elementLines(element);
    if (lines.length === 0) {
      continue;
    }

    features.push({
      type: "Feature",
      id: `${element.type === "relation" ? "r" : "w"}${element.id}`,
      properties: featureProperties(element.tags),
      geometry: { type: "MultiLineString", coordinates: lines },
    });
  }

  return { type: "FeatureCollection", features };
};

/** Fetches and converts one bbox from Overpass. Throws on a failed request. */
export const fetchTrailCollection = async (
  bbox: TrailBbox,
  endpoint?: string,
): Promise<TrailCollection> => {
  const payload = await fetchOverpass(overpassQuery(bbox), endpoint);

  const collection = overpassToTrailCollection(payload);

  // Overpass reports query timeouts as a `remark` with a partial or empty body.
  if (collection.features.length === 0 && payload.remark) {
    throw new Error(`Overpass returned no trails: ${payload.remark}`);
  }

  return collection;
};
