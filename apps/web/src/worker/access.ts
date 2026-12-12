import type { MiddlewareHandler } from "hono";
import { defineMiddleware } from "hono/handler";
import { HTTPException } from "hono/http-exception";
import { jwk } from "hono/jwk";
import type { JwtVariables } from "hono/jwt";

/**
 * Cloudflare Access guard for the gateway Worker.
 *
 * Access normally blocks unauthenticated requests at the edge, before this
 * Worker runs. The guard is defense in depth. It uses Hono's official `jwk`
 * middleware for remote JWKS verification (RS256, issuer, audience, and the
 * standard time claims) and then checks that the signed-in email is the owner.
 *
 * This Worker serves static assets through Cloudflare's assets router, so
 * `ctx.access` is not propagated to the user Worker. Cloudflare documents
 * validating the `Cf-Access-Jwt-Assertion` header instead:
 * https://developers.cloudflare.com/workers/configuration/cloudflare-access/
 *
 * Hono's `jwk` middleware expects `Authorization: Bearer <token>`, while
 * Access forwards the raw JWT in `Cf-Access-Jwt-Assertion`; the guard maps one
 * to the other before delegating verification to `jwk`.
 */

type AccessPayload = {
  email?: string;
};

type AccessVariables = JwtVariables<AccessPayload>;

export type AccessEnv = {
  Bindings: Env;
  Variables: AccessVariables;
};

type AccessGuardOptions = {
  /** Defaults to the Vite dev build. Tests override this explicitly. */
  bypass?: boolean;
};

type AccessConfig = {
  teamDomain: string;
  audience: string;
  ownerEmail: string;
};

const normalizeTeamDomain = (teamDomain: string) => {
  let end = teamDomain.length;
  while (end > 0 && teamDomain[end - 1] === "/") {
    end -= 1;
  }

  return teamDomain.slice(0, end);
};

const readAccessConfig = (env: Env): AccessConfig | null => {
  const teamDomain = normalizeTeamDomain((env.CF_ACCESS_TEAM_DOMAIN ?? "").trim());
  const audience = (env.CF_ACCESS_AUD ?? "").trim();
  const ownerEmail = (env.OWNER_EMAIL ?? "").trim().toLowerCase();

  return teamDomain && audience && ownerEmail ? { teamDomain, audience, ownerEmail } : null;
};

/**
 * Cloudflare Access publishes its signing keys as a JWKS and rotates them.
 * Hono's `jwk` middleware fetches the JWKS on demand; ask the Workers cache to
 * keep it for a short window instead of hitting the endpoint for every request.
 * Build the init per request so the abort timeout starts with this lookup.
 */
const jwksFetchInit = (): RequestInit => ({
  cf: { cacheEverything: true, cacheTtl: 600 },
  signal: AbortSignal.timeout(5000),
});

const isOwner = (payload: AccessPayload | undefined, ownerEmail: string) => {
  const email = payload?.email;
  return typeof email === "string" && email.trim().toLowerCase() === ownerEmail;
};

/**
 * Builds the guard.
 *
 * It fails closed in production when the Access variables are missing. Local
 * Vite builds bypass it because Cloudflare Access is not in front of
 * `localhost`; `bypass` stays injectable so tests can exercise both paths.
 */
export const createAccessGuard = ({
  bypass = import.meta.env?.DEV,
}: AccessGuardOptions = {}): MiddlewareHandler<AccessEnv> =>
  defineMiddleware<AccessEnv>(async (context, next) => {
    if (bypass) {
      await next();
      return undefined;
    }

    const config = readAccessConfig(context.env);

    if (!config) {
      return context.json({ error: "access_not_configured" }, 500);
    }

    // Map Cloudflare's raw JWT header to the Bearer header Hono's jwk() reads.
    // Removing any non-Access Authorization header also prevents a client from
    // supplying its own token when Access has not authenticated the request.
    const accessToken = context.req.header("cf-access-jwt-assertion");

    if (accessToken) {
      context.req.raw.headers.set("Authorization", `Bearer ${accessToken}`);
    } else {
      context.req.raw.headers.delete("Authorization");
    }

    const verifyAccessToken = jwk(
      {
        jwks_uri: `${config.teamDomain}/cdn-cgi/access/certs`,
        alg: ["RS256"],
        verification: {
          iss: config.teamDomain,
          aud: config.audience,
        },
      },
      jwksFetchInit(),
    );

    let forbidden = false;

    try {
      await verifyAccessToken(context, async () => {
        if (!isOwner(context.get("jwtPayload"), config.ownerEmail)) {
          forbidden = true;
          return;
        }

        await next();
      });
    } catch (error) {
      // Hono's jwk() throws an HTTPException with a plain-text challenge. Keep
      // the gateway's stable JSON error contract for API clients.
      if (error instanceof HTTPException && error.status === 401) {
        return context.json({ error: "unauthorized" }, 401);
      }

      throw error;
    }

    if (forbidden) {
      return context.json({ error: "forbidden" }, 403);
    }

    return undefined;
  });

/** Gateway middleware instance; production mode is selected at build time. */
export const accessGuard = createAccessGuard();
