import { describe, expect, it } from "vite-plus/test";
import app from "./index";

describe("GET /api/health", () => {
  it("returns the contract-shaped liveness payload", async () => {
    const response = await app.request("/api/health");

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ ok: true });
  });
});
