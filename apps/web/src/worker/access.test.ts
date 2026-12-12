import { Hono } from "hono";
import { sign } from "hono/jwt";
import { HttpResponse } from "msw";
import { http } from "msw/http";
import { beforeAll, beforeEach, describe, expect, it } from "vite-plus/test";

import { createTestEnv } from "~/test/env";
import { server } from "~/test/server";

import type { AccessEnv } from "./access";
import { createAccessGuard } from "./access";

const TEAM_DOMAIN = "https://team.cloudflareaccess.com";
const AUDIENCE = "aud-tag";
const OWNER_EMAIL = "owner@example.com";
const KEY_ID = "test-key";

let privateJwk: JsonWebKey & { kid: string; alg: string };
let publicJwk: JsonWebKey & { kid: string; alg: string; use: string };

beforeAll(async () => {
  const keyPair = await crypto.subtle.generateKey(
    {
      name: "RSASSA-PKCS1-v1_5",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    true,
    ["sign", "verify"],
  );

  privateJwk = {
    ...(await crypto.subtle.exportKey("jwk", keyPair.privateKey)),
    kid: KEY_ID,
    alg: "RS256",
  };
  publicJwk = {
    ...(await crypto.subtle.exportKey("jwk", keyPair.publicKey)),
    kid: KEY_ID,
    alg: "RS256",
    use: "sig",
  };
});

beforeEach(() => {
  server.use(
    http.get(`${TEAM_DOMAIN}/cdn-cgi/access/certs`, () => HttpResponse.json({ keys: [publicJwk] })),
  );
});

const createApp = (guard = createAccessGuard({ bypass: false })) =>
  new Hono<AccessEnv>().use("*", guard).get("/", (context) => context.json({ ok: true }));

const configuredEnv = () =>
  createTestEnv({
    CF_ACCESS_TEAM_DOMAIN: TEAM_DOMAIN,
    CF_ACCESS_AUD: AUDIENCE,
    OWNER_EMAIL,
  });

const createToken = async (overrides: Record<string, unknown> = {}) => {
  const now = Math.floor(Date.now() / 1000);

  return sign(
    {
      email: OWNER_EMAIL,
      iss: TEAM_DOMAIN,
      aud: AUDIENCE,
      iat: now,
      nbf: now,
      exp: now + 3600,
      ...overrides,
    },
    privateJwk,
    "RS256",
  );
};

const withToken = (token: string) => ({
  headers: { "cf-access-jwt-assertion": token },
});

describe("createAccessGuard", () => {
  it("bypasses the guard in the Vite dev build by default", async () => {
    const response = await createApp(createAccessGuard()).request("/", {}, createTestEnv());

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toStrictEqual({ ok: true });
  });

  it("allows requests when the bypass is explicitly enabled", async () => {
    const response = await createApp(createAccessGuard({ bypass: true })).request(
      "/",
      {},
      createTestEnv(),
    );

    expect(response.status).toBe(200);
  });

  it("fails closed when the Access configuration is missing", async () => {
    const response = await createApp().request("/", {}, createTestEnv());

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toStrictEqual({ error: "access_not_configured" });
  });

  it("rejects a request without an Access JWT", async () => {
    const response = await createApp().request("/", {}, configuredEnv());

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toStrictEqual({ error: "unauthorized" });
  });

  it("rejects an unparseable Access JWT", async () => {
    const response = await createApp().request("/", withToken("not-a-jwt"), configuredEnv());

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toStrictEqual({ error: "unauthorized" });
  });

  it("ignores a bare Authorization header when Access did not authenticate", async () => {
    const token = await createToken();
    const response = await createApp().request(
      "/",
      { headers: { Authorization: `Bearer ${token}` } },
      configuredEnv(),
    );

    expect(response.status).toBe(401);
  });

  it("rejects a token for another audience", async () => {
    const token = await createToken({ aud: "another-audience" });
    const response = await createApp().request("/", withToken(token), configuredEnv());

    expect(response.status).toBe(401);
  });

  it("rejects a token from another issuer", async () => {
    const token = await createToken({ iss: "https://other.cloudflareaccess.com" });
    const response = await createApp().request("/", withToken(token), configuredEnv());

    expect(response.status).toBe(401);
  });

  it("rejects an expired token", async () => {
    const token = await createToken({ exp: Math.floor(Date.now() / 1000) - 60 });
    const response = await createApp().request("/", withToken(token), configuredEnv());

    expect(response.status).toBe(401);
  });

  it("rejects a verified identity that is not the owner", async () => {
    const token = await createToken({ email: "someone@example.com" });
    const response = await createApp().request("/", withToken(token), configuredEnv());

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toStrictEqual({ error: "forbidden" });
  });

  it("rejects a service-token identity without an owner email", async () => {
    const token = await createToken({ email: undefined, common_name: "service-token.access" });
    const response = await createApp().request("/", withToken(token), configuredEnv());

    expect(response.status).toBe(403);
  });

  it("allows the owner and normalizes the configured domain and email", async () => {
    const token = await createToken({ email: "Owner@Example.com" });
    const response = await createApp().request(
      "/",
      withToken(token),
      createTestEnv({
        CF_ACCESS_TEAM_DOMAIN: `${TEAM_DOMAIN}/`,
        CF_ACCESS_AUD: ` ${AUDIENCE} `,
        OWNER_EMAIL: "owner@example.com",
      }),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toStrictEqual({ ok: true });
  });
});
