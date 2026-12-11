import { describe, expect, it } from "vite-plus/test";
import app from "./index";

describe("GET /api/health", () => {
  it("returns the contract-shaped liveness payload", async () => {
    const response = await app.request("/api/health");

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ ok: true });
  });
});

describe("gateway middleware", () => {
  it("adds a request id and the standard security headers", async () => {
    const response = await app.request("/api/health");

    expect(response.headers.get("x-request-id")).toMatch(/^[\w-]+$/);
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("cross-origin-resource-policy")).toBe("same-origin");
  });

  it("reuses a valid incoming request id", async () => {
    const response = await app.request("/api/health", {
      headers: { "x-request-id": "client-request-id" },
    });

    expect(response.headers.get("x-request-id")).toBe("client-request-id");
  });
});
