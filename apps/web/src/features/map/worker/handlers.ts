import { createFactory } from "hono/factory";

import { parseTrailBbox, TRAIL_CACHE_CONTROL } from "./trails";
import { fetchTrailCollection } from "./waymarkedtrails";

/** Handlers written outside the router still see `Env` through the factory. */
const factory = createFactory<{ Bindings: Env }>();

/**
 * Validates the viewport bbox and proxies the Waymarked Trails hiking API.
 * The router's cache middleware stores successful responses for a day.
 */
export const getTrails = factory.defineHandler(async (context) => {
  const bbox = parseTrailBbox(context.req.query("bbox"));

  if (!bbox) {
    return context.json({ error: "invalid_bbox" }, 400);
  }

  try {
    const collection = await fetchTrailCollection(bbox, context.env.TRAILS_API_URL || undefined);

    return Response.json(collection, {
      headers: {
        "content-type": "application/geo+json; charset=utf-8",
        "cache-control": TRAIL_CACHE_CONTROL,
      },
    });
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
