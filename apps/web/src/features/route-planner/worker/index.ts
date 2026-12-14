import { Hono } from "hono";
import { defineMiddleware } from "hono/handler";

import {
  createBodyLimit,
  rejectCrossSiteRequests,
  requireJsonContentType,
} from "~/worker/request-guards";

import { MAX_ROUTE_REQUEST_BYTES } from "./contract";
import {
  createRouteFolder,
  createRoutePlan,
  deleteRouteFolder,
  deleteRoutePlan,
  getRoutePlans,
  previewRoute,
  updateRouteFolder,
  updateRouteFolderVisibility,
  updateRoutePlan,
} from "./handlers";

/**
 * Saved-route responses are per-owner state, so no shared cache may store them.
 * The middleware covers success, validation, and error responses alike.
 */
const noStore = defineMiddleware(async (context, next) => {
  await next();
  context.header("cache-control", "no-store");
  return undefined;
});

const routeBodyLimit = createBodyLimit({
  maxSize: MAX_ROUTE_REQUEST_BYTES,
  error: "route_request_too_large",
});

/**
 * `/api/route-plans` — saved folders and route plans.
 *
 * Every unsafe request rejects cross-site browser fetch metadata, requires a
 * JSON media type, and is bounded before the handler buffers the body. The
 * `*` mount also covers DELETE, which carries no body, so a cross-site delete is
 * rejected even though the JSON guards do not apply.
 */
const routePlans = new Hono<{ Bindings: Env }>()
  .use("*", noStore)
  .use("*", rejectCrossSiteRequests)
  .get("/", getRoutePlans)
  .post("/", requireJsonContentType, routeBodyLimit, createRoutePlan)
  .post("/preview", requireJsonContentType, routeBodyLimit, previewRoute)
  .patch("/:routeId", requireJsonContentType, routeBodyLimit, updateRoutePlan)
  .delete("/:routeId", deleteRoutePlan)
  .post("/folders", requireJsonContentType, routeBodyLimit, createRouteFolder)
  .patch(
    "/folders/:folderId/visibility",
    requireJsonContentType,
    routeBodyLimit,
    updateRouteFolderVisibility,
  )
  .patch("/folders/:folderId", requireJsonContentType, routeBodyLimit, updateRouteFolder)
  .delete("/folders/:folderId", deleteRouteFolder);

export default routePlans;
