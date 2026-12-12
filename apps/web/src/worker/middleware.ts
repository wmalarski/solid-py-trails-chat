import { rateLimiter } from "hono-rate-limiter";
import { HTTPException } from "hono/http-exception";
import { logger } from "hono/logger";
import { requestId } from "hono/request-id";
import { secureHeaders } from "hono/secure-headers";
import { timeout } from "hono/timeout";

/**
 * Cross-cutting middleware for the gateway Worker.
 *
 * Request ids and security headers apply to every route. The timeout bounds a
 * handler's time-to-first-byte; a streaming response is returned as soon as its
 * headers arrive, so the budget does not cap the lifetime of the stream.
 */
const GATEWAY_TIMEOUT_MS = 30_000;

/** Logs `--> METHOD path status duration` for every request. */
export const requestLogger = logger();

/** Reuses a valid incoming request id or generates a UUID for this request. */
export const requestIdMiddleware = requestId();

/**
 * Adds the standard browser security headers to every Worker response.
 *
 * Static HTML and assets are served by the assets binding, so their policy
 * lives in `public/_headers`. API responses are JSON or SSE and have no
 * document features to allow, so their policy can deny everything.
 */
export const secureHeadersMiddleware = secureHeaders({
  contentSecurityPolicy: {
    defaultSrc: ["'none'"],
    baseUri: ["'none'"],
    formAction: ["'none'"],
    frameAncestors: ["'none'"],
  },
  permissionsPolicy: {
    accelerometer: [],
    autoplay: [],
    browsingTopics: [],
    camera: [],
    displayCapture: [],
    encryptedMedia: [],
    geolocation: [],
    gyroscope: [],
    magnetometer: [],
    microphone: [],
    midi: [],
    payment: [],
    pictureInPicture: [],
    publickeyCredentialsGet: [],
    screenWakeLock: [],
    usb: [],
    xrSpatialTracking: [],
  },
});

/**
 * Applies Cloudflare's native Rate Limiting API to API requests.
 *
 * The quota and window live in `wrangler.jsonc` (`ratelimits`) rather than in
 * code, so each edge location enforces the same budget without a shared store.
 * Health checks are excluded so API traffic cannot fail liveness probes.
 */
export const apiRateLimiter = rateLimiter<{ Bindings: Env }>({
  binding: (context) => context.env.API_RATE_LIMITER,
  keyGenerator: (context) =>
    context.req.header("cf-connecting-ip") ??
    context.req.header("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown",
  message: { error: "rate_limited" },
  skip: (context) => context.req.path === "/api/health",
});

const timeoutException = () =>
  new HTTPException(504, {
    res: Response.json({ error: "gateway_timeout" }, { status: 504 }),
  });

/** Builds a timeout middleware so a route can choose a budget other than the default. */
export const createRequestTimeout = (duration = GATEWAY_TIMEOUT_MS) =>
  timeout(duration, timeoutException);

export const requestTimeout = createRequestTimeout();
