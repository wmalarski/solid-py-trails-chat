import { Hono } from "hono";
import { cache } from "hono/cache";

import { getTrails } from "./handlers";
import { parseTrailBbox, TRAIL_CACHE_CONTROL, trailCacheKey } from "./trails";

/**
 * `/api/trails` — trail-data proxy that feeds the map viewport.
 *
 * Hono's cache middleware stores successful viewport responses in the Worker's
 * edge cache. The key generator normalizes the bbox and adds the server data
 * version, so coordinate rounding differences and unrelated query parameters
 * do not create duplicate entries.
 */
const trails = new Hono<{ Bindings: Env }>()
  .use(
    "/",
    cache({
      cacheName: "trails",
      cacheControl: TRAIL_CACHE_CONTROL,
      keyGenerator: (context) => {
        const bbox = parseTrailBbox(context.req.query("bbox"));
        return bbox ? trailCacheKey(bbox) : context.req.url;
      },
      // The Node test runner has no Cache API; the Worker always has one.
      onCacheNotAvailable: false,
    }),
  )
  .get("/", getTrails);

export default trails;
