import { createFactory } from "hono/factory";
import { fetchTrailCollection } from "../../../integrations/overpass/trails";
import { EDGE_CACHE_TTL_SECONDS, matchTrailCache, parseTrailBbox, putTrailCache } from "./trails";

/** Handlers written outside the router still see `Env` through the factory. */
const factory = createFactory<{ Bindings: Env }>();

/**
 * Validates the viewport bbox, serves it from the edge cache when possible, and
 * otherwise proxies Overpass, caching the GeoJSON response for a day.
 */
export const getTrails = factory.defineHandler(async (context) => {
  const bbox = parseTrailBbox(context.req.query("bbox"));

  if (!bbox) {
    return context.json({ error: "invalid_bbox" }, 400);
  }

  const cached = await matchTrailCache(bbox);
  if (cached) {
    return cached;
  }

  try {
    const collection = await fetchTrailCollection(bbox, context.env.OVERPASS_URL || undefined);
    const response = new Response(JSON.stringify(collection), {
      headers: {
        "content-type": "application/geo+json; charset=utf-8",
        "cache-control": `public, max-age=${EDGE_CACHE_TTL_SECONDS}`,
      },
    });

    let waitUntil: ((promise: Promise<unknown>) => void) | undefined;

    try {
      waitUntil = (promise) => context.executionCtx.waitUntil(promise);
    } catch {
      // Local Node test runners do not expose an execution context.
    }

    putTrailCache(bbox, response, waitUntil);

    return response;
  } catch (error) {
    return context.json(
      {
        error: "trails_unavailable",
        message: error instanceof Error ? error.message : "Trail data request failed.",
      },
      502,
    );
  }
});
