import { Hono } from "hono";
import { createHealthResponse, parseChatRequestJson } from "@app/contracts";
import { fetchTrailCollection } from "../integrations/overpass/trails";
import { EDGE_CACHE_TTL_SECONDS, matchTrailCache, parseTrailBbox, putTrailCache } from "./trails";

const app = new Hono<{ Bindings: Env }>()
  .get("/api/health", (context) => context.json(createHealthResponse()))
  .get("/api/trails", async (context) => {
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
  })
  .post("/api/chat", async (context) => {
    // TODO: authenticate and rate limit.
    // Buffer the small JSON request so Valibot can parse and validate it before
    // it reaches the Python service; stream the service response straight back.
    const request = parseChatRequestJson(await context.req.text());

    if (!request) {
      return context.json({ error: "invalid_chat_request" }, 400);
    }

    return context.env.CHAT.fetch("https://chat.internal/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(request),
    });
  })
  .notFound((context) => context.json({ error: "not_found" }, 404));

export default app;

export type AppType = typeof app;
