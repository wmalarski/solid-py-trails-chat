import type { Context, MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import { defineMiddleware } from "hono/handler";

/**
 * Reusable request guards for JSON Worker routes.
 *
 * These live beside the gateway entry rather than in one feature slice so
 * every slice can apply the same media-type, origin, and body-size policy.
 */

/** True when a `Content-Type` value names JSON, ignoring parameters. */
export const isJsonContentType = (value: string | undefined): boolean => {
  if (!value) {
    return false;
  }

  // Accept parameters such as `charset=utf-8`, but not another media type.
  const [mediaType] = value.split(";", 1);
  return mediaType?.trim().toLowerCase() === "application/json";
};

/**
 * Rejects requests that do not send JSON.
 *
 * Requiring a non-simple media type also forces a CORS preflight for
 * cross-origin browser requests, which is the primary CSRF defense for JSON
 * APIs.
 */
export const requireJsonContentType = defineMiddleware(async (context, next) => {
  if (!isJsonContentType(context.req.header("content-type"))) {
    return context.json({ error: "unsupported_media_type" }, 415);
  }

  await next();
  return undefined;
});

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/** `none` means a user-initiated navigation; absent means a non-browser client. */
const DEFAULT_ALLOWED_SEC_FETCH_SITES = ["same-origin", "none"] as const;

export type CrossSiteGuardOptions = {
  /** Allowed `Sec-Fetch-Site` values. Defaults to `same-origin` and `none`. */
  allowedSecFetchSites?: readonly string[];
  /** Allow an `Origin`. Defaults to an exact match with the request origin. */
  isAllowedOrigin?: (origin: string, context: Context) => boolean | Promise<boolean>;
  /** Stable error code returned as `{ error }`. Defaults to `cross_site_request`. */
  error?: string;
};

/**
 * Builds a fetch-metadata guard that rejects unsafe requests a browser marks as
 * coming from another site.
 *
 * Hono's `csrf` middleware checks only content types an HTML form can send, so
 * it intentionally skips `application/json`. Mount `csrf()` for form-like
 * routes and this guard where an unsafe JSON route needs the same Origin /
 * Sec-Fetch-Site check.
 *
 * This is request admission, not CORS: CORS controls whether a browser may read
 * a response, while this guard decides whether the request may run at all.
 * Safe methods are ignored, so the guard can be mounted on a whole router.
 * Requests from non-browser clients send no fetch metadata and are allowed:
 * they cannot be forged by a victim's browser. A present header is always
 * enforced, so a browser's same-site or cross-site request is rejected.
 */
export const createCrossSiteGuard = ({
  allowedSecFetchSites = DEFAULT_ALLOWED_SEC_FETCH_SITES,
  isAllowedOrigin = (origin, context) => origin === new URL(context.req.url).origin,
  error = "cross_site_request",
}: CrossSiteGuardOptions = {}): MiddlewareHandler => {
  const allowedSites = new Set(allowedSecFetchSites);

  return defineMiddleware(async (context, next) => {
    if (SAFE_METHODS.has(context.req.method)) {
      await next();
      return undefined;
    }

    const origin = context.req.header("origin");

    if (origin && !(await isAllowedOrigin(origin, context))) {
      return context.json({ error }, 403);
    }

    const secFetchSite = context.req.header("sec-fetch-site");

    if (secFetchSite && !allowedSites.has(secFetchSite)) {
      return context.json({ error }, 403);
    }

    await next();
    return undefined;
  });
};

/** Default same-origin guard for unsafe requests. */
export const rejectCrossSiteRequests = createCrossSiteGuard();

export type BodyLimitGuardOptions = {
  /** Maximum body size in bytes. */
  maxSize: number;
  /** Stable error code returned as `{ error }`. Defaults to `payload_too_large`. */
  error?: string;
};

/**
 * Builds a Hono `bodyLimit` that keeps the gateway's JSON error contract.
 *
 * Call it before the handler reads the body: an oversized `Content-Length` is
 * rejected immediately, and a chunked body stops buffering at the ceiling.
 */
export const createBodyLimit = ({
  maxSize,
  error = "payload_too_large",
}: BodyLimitGuardOptions): MiddlewareHandler =>
  bodyLimit({
    maxSize,
    onError: (context) => context.json({ error }, 413),
  });
