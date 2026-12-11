import { parseTrailBboxQuery } from "@app/contracts";
import type { TrailBbox } from "../../../shared/trails";
import {
  createEdgeCache,
  type EdgeCacheWaitUntil,
} from "../../../integrations/cloudflare/edge-cache";

const TRAIL_CACHE_ORIGIN = "https://trails-cache.internal";
const TRAIL_CACHE_VERSION = "v1";

export const EDGE_CACHE_TTL_SECONDS = 24 * 60 * 60;

const trailEdgeCache = createEdgeCache({
  origin: TRAIL_CACHE_ORIGIN,
  version: TRAIL_CACHE_VERSION,
});

/**
 * Parses the `bbox=west,south,east,north` query value.
 *
 * The Valibot contract rejects malformed, inverted, antimeridian-crossing, and
 * oversized boxes before they can become an Overpass query.
 */
export const parseTrailBbox = (value: string | undefined): TrailBbox | null =>
  parseTrailBboxQuery(value);

/** Stable edge-cache key for a validated bbox. */
export const trailCacheKey = (bbox: TrailBbox) => {
  const value = [bbox.west, bbox.south, bbox.east, bbox.north]
    .map((coordinate) => coordinate.toFixed(5))
    .join(",");

  return trailEdgeCache.key("/api/trails", { bbox: value });
};

/** Returns a cached bbox response when the edge cache is available. */
export const matchTrailCache = (bbox: TrailBbox) => trailEdgeCache.match(trailCacheKey(bbox));

/** Stores a bbox response at the edge, using `waitUntil` when the runtime has it. */
export const putTrailCache = (
  bbox: TrailBbox,
  response: Response,
  waitUntil?: EdgeCacheWaitUntil,
) => {
  trailEdgeCache.put(trailCacheKey(bbox), response, waitUntil);
};
