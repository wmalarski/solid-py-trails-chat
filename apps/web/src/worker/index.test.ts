import { describe, expect, it } from "vite-plus/test";

import { createTestEnv } from "~/test/env";

import app from "./index";

const requestIdPattern = /^[\w-]+$/u;

describe("GET /api/health", () => {
  it("returns the contract-shaped liveness payload", async () => {
    const response = await app.request("/api/health", {}, createTestEnv());

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toStrictEqual({ ok: true });
  });
});

describe("gateway middleware", () => {
  it("adds a request id and the standard security headers", async () => {
    const response = await app.request("/api/health", {}, createTestEnv());

    expect(response.headers.get("x-request-id")).toMatch(requestIdPattern);
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("cross-origin-resource-policy")).toBe("same-origin");
    expect(response.headers.get("content-security-policy")).toContain("default-src 'none'");
    expect(response.headers.get("permissions-policy")).toContain("camera=()");
  });

  it("reuses a valid incoming request id", async () => {
    const response = await app.request(
      "/api/health",
      {
        headers: { "x-request-id": "client-request-id" },
      },
      createTestEnv(),
    );

    expect(response.headers.get("x-request-id")).toBe("client-request-id");
  });

  it("returns Hono's 403 for a cross-origin form post", async () => {
    const response = await app.request(
      "/api/trails",
      {
        method: "POST",
        headers: {
          "content-type": "application/x-www-form-urlencoded",
          origin: "https://evil.example",
        },
        body: "bbox=1",
      },
      createTestEnv(),
    );

    expect(response.status).toBe(403);
    await expect(response.text()).resolves.toBe("Forbidden");
  });

  it("lets a bodyless unsafe request through to the route guard", async () => {
    const response = await app.request("/api/trails", { method: "DELETE" }, createTestEnv());

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toStrictEqual({ error: "not_found" });
  });

  it("returns a JSON 429 when the rate limit binding rejects the request", async () => {
    const response = await app.request(
      "/api/trails?bbox=nope",
      {},
      createTestEnv({
        API_RATE_LIMITER: {
          limit: () => ({ success: false }),
        },
      }),
    );

    expect(response.status).toBe(429);
    await expect(response.json()).resolves.toStrictEqual({ error: "rate_limited" });
  });

  it("does not rate limit the health probe", async () => {
    const response = await app.request(
      "/api/health",
      {},
      createTestEnv({
        API_RATE_LIMITER: {
          limit: () => ({ success: false }),
        },
      }),
    );

    expect(response.status).toBe(200);
  });
});
