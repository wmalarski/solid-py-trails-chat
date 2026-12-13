import { Hono } from "hono";
import { csrf } from "hono/csrf";
import { defineHandler, defineMiddleware } from "hono/handler";

import chat from "~/features/chat/worker";
import trails from "~/features/map/worker";
import routePlans from "~/features/route-planner/worker";

import type { AccessEnv } from "./access";
import { accessGuard } from "./access";
import { createHealthResponse } from "./health";
import {
  apiRateLimiter,
  requestIdMiddleware,
  requestLogger,
  requestTimeout,
  secureHeadersMiddleware,
} from "./middleware";

const formCsrf = csrf();

/**
 * Hono's `csrf` treats a missing content type as `text/plain`, so a bodyless
 * DELETE from a non-browser client would be rejected before the slice's
 * fetch-metadata guard runs. A form submission always declares its media type,
 * so requests without one go straight to that guard.
 */
const formSubmissionCsrf = defineMiddleware(async (context, next) => {
  if (!context.req.header("content-type")) {
    await next();
    return undefined;
  }

  await formCsrf(context, next);
  return undefined;
});

/**
 * The gateway Worker.
 *
 * Each feature slice owns its router under `features/<slice>/worker` and mounts
 * here with `app.route()`, so routes and their handlers stay next to the rest of
 * the slice. Cross-cutting endpoints such as the liveness probe stay here.
 */
const app = new Hono<AccessEnv>()
  .use("*", requestIdMiddleware)
  .use("*", requestLogger)
  .use("*", secureHeadersMiddleware)
  // Reject requests that bypass Cloudflare Access before they spend rate-limit
  // quota. In production Access already gates the edge; this checks the JWT it
  // forwards and verifies the signed-in email is the owner.
  .use("*", accessGuard)
  .use("*", requestTimeout)
  .use("/api/*", formSubmissionCsrf)
  .use("/api/*", apiRateLimiter)
  .get(
    "/api/health",
    defineHandler(() => createHealthResponse()),
  )
  .route("/api/trails", trails)
  .route("/api/chat", chat)
  .route("/api/route-plans", routePlans)
  .notFound((context) => context.json({ error: "not_found" }, 404));

export default app;

export type AppType = typeof app;
