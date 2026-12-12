import { HttpResponse } from "msw";
import { http } from "msw/http";
import { describe, expect, it } from "vite-plus/test";

import { createTestEnv } from "~/test/env";
import { server } from "~/test/server";
import app from "~/worker";

import { parseTrailBbox, trailCacheKey } from "./trails";

describe("parseTrailBbox", () => {
  it("parses a valid west,south,east,north box", () => {
    expect(parseTrailBbox("19.85,49.25,19.92,49.28")).toStrictEqual({
      west: 19.85,
      south: 49.25,
      east: 19.92,
      north: 49.28,
    });
  });

  it("rejects missing, malformed, inverted, and oversized boxes", () => {
    expect(parseTrailBbox(undefined)).toBeNull();
    expect(parseTrailBbox("19.85,49.25,19.92")).toBeNull();
    expect(parseTrailBbox("19.85,,19.92,49.28")).toBeNull();
    expect(parseTrailBbox("19.92,49.25,19.85,49.28")).toBeNull();
    expect(parseTrailBbox("19.85,49.28,19.92,49.25")).toBeNull();
    expect(parseTrailBbox("-80,-40,80,40")).toBeNull();
    expect(parseTrailBbox("0,89,1,90")).toBeNull();
  });
});

describe("trailCacheKey", () => {
  it("rounds coordinates to a stable key", () => {
    expect(trailCacheKey({ west: 19.8500001, south: 49.25, east: 19.92, north: 49.28 })).toBe(
      "https://trails-cache.internal/api/trails?bbox=19.85000%2C49.25000%2C19.92000%2C49.28000&v=v1",
    );
  });
});

describe("GET /api/trails", () => {
  const overpassHandler = (payload: Record<string, unknown>) =>
    http.post("https://overpass-api.de/api/interpreter", () => HttpResponse.json(payload));

  it("rejects an invalid bbox before calling Overpass", async () => {
    const response = await app.request("/api/trails?bbox=nope", {}, createTestEnv());

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toStrictEqual({ error: "invalid_bbox" });
  });

  it("proxies a valid bbox as GeoJSON", async () => {
    server.use(
      overpassHandler({
        elements: [
          {
            type: "way",
            id: 42,
            tags: { name: "Standalone path" },
            geometry: [
              { lat: 49.25, lon: 19.86 },
              { lat: 49.26, lon: 19.87 },
            ],
          },
        ],
      }),
    );

    const response = await app.request(
      "/api/trails?bbox=19.85,49.25,19.92,49.28",
      {},
      createTestEnv({
        OVERPASS_URL: "https://overpass-api.de/api/interpreter",
      }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("public, max-age=86400");
    await expect(response.json()).resolves.toMatchObject({
      type: "FeatureCollection",
      features: [{ id: "w42", properties: { name: "Standalone path" } }],
    });
  });

  it("turns an Overpass error payload into a 502", async () => {
    server.use(overpassHandler({ error: "permanently banned" }));

    const response = await app.request(
      "/api/trails?bbox=19.85,49.25,19.92,49.28",
      {},
      createTestEnv({
        OVERPASS_URL: "https://overpass-api.de/api/interpreter",
      }),
    );

    expect(response.status).toBe(502);
    await expect(response.json()).resolves.toMatchObject({ error: "trails_unavailable" });
  });
});
