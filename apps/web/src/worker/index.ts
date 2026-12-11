import { defineHandler } from "hono/handler";
import { Hono } from "hono";
import { createHealthResponse } from "./health";
import {
  apiRateLimiter,
  requestIdMiddleware,
  requestLogger,
  requestTimeout,
  secureHeadersMiddleware,
} from "./middleware";
import chat from "~/features/chat/worker";
import trails from "~/features/map/worker";

/**
 * The gateway Worker.
 *
 * Each feature slice owns its router under `features/<slice>/worker` and mounts
 * here with `app.route()`, so routes and their handlers stay next to the rest of
 * the slice. Cross-cutting endpoints such as the liveness probe stay here.
 */
const app = new Hono<{ Bindings: Env }>()
  .use("*", requestIdMiddleware)
  .use("*", requestLogger)
  .use("*", secureHeadersMiddleware)
  .use("*", requestTimeout)
  .use("/api/*", apiRateLimiter)
  .get(
    "/api/health",
    defineHandler(() => createHealthResponse()),
  )
  .route("/api/trails", trails)
  .route("/api/chat", chat)
  .notFound((context) => context.json({ error: "not_found" }, 404));

export default app;

export type AppType = typeof app;
