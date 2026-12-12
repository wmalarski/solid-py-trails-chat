import type { TrailBbox } from "./contract";
import { parseTrailBboxQuery } from "./contract";

const TRAIL_CACHE_ORIGIN = "https://trails-cache.internal";
const TRAIL_CACHE_VERSION = "v1";

const TRAIL_CACHE_TTL_SECONDS = 24 * 60 * 60;
export const TRAIL_CACHE_CONTROL = `public, max-age=${TRAIL_CACHE_TTL_SECONDS}`;

/**
 * Parses the `bbox=west,south,east,north` query value.
 *
 * The Valibot contract rejects malformed, inverted, antimeridian-crossing, and
 * oversized boxes before they can become an upstream trail query.
 */
export const parseTrailBbox = (value: string | undefined): TrailBbox | null =>
  parseTrailBboxQuery(value);

/**
 * Stable edge-cache key for a validated bbox.
 *
 * Rounding every coordinate keeps visually identical viewports on one entry,
 * and the internal origin keeps the key independent of the request host.
 */
export const trailCacheKey = (bbox: TrailBbox) => {
  const search = new URLSearchParams({
    bbox: [bbox.west, bbox.south, bbox.east, bbox.north]
      .map((coordinate) => coordinate.toFixed(5))
      .join(","),
    v: TRAIL_CACHE_VERSION,
  });

  return `${TRAIL_CACHE_ORIGIN}/api/trails?${search.toString()}`;
};
