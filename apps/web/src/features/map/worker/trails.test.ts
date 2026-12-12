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
  const TRAILS_API = "https://hiking.waymarkedtrails.org";

  const trailsUpstreamHandlers = (routes: unknown[], segments: unknown[] = []) => [
    http.get(`${TRAILS_API}/api/v1/list/by_area`, () => HttpResponse.json({ results: routes })),
    http.get(`${TRAILS_API}/api/v1/list/segments`, () =>
      HttpResponse.json({ type: "FeatureCollection", features: segments }),
    ),
  ];

  it("rejects an invalid bbox before calling the trail API", async () => {
    const response = await app.request("/api/trails?bbox=nope", {}, createTestEnv());

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toStrictEqual({ error: "invalid_bbox" });
  });

  it("proxies a valid bbox as GeoJSON", async () => {
    server.use(
      ...trailsUpstreamHandlers(
        [{ id: 42, name: "Standalone path", group: "REG", symbol_id: "osmc_REG_white_red-bar" }],
        [
          {
            id: 42,
            geometry: {
              type: "LineString",
              coordinates: [
                [2_209_691.89, 6_317_388.12],
                [2_217_484.26, 6_322_505.77],
              ],
            },
          },
        ],
      ),
    );

    const response = await app.request(
      "/api/trails?bbox=19.85,49.25,19.92,49.28",
      {},
      createTestEnv({
        TRAILS_API_URL: TRAILS_API,
      }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("public, max-age=86400");
    await expect(response.json()).resolves.toMatchObject({
      type: "FeatureCollection",
      features: [
        {
          id: "r42",
          properties: { name: "Standalone path", network: "rwn", colour: "red" },
        },
      ],
    });
  });

  it("turns an upstream error payload into a 502", async () => {
    server.use(
      http.get(`${TRAILS_API}/api/v1/list/by_area`, () =>
        HttpResponse.json({ error: "database offline" }, { status: 500 }),
      ),
    );

    const response = await app.request(
      "/api/trails?bbox=19.85,49.25,19.92,49.28",
      {},
      createTestEnv({
        TRAILS_API_URL: TRAILS_API,
      }),
    );

    expect(response.status).toBe(502);
    await expect(response.json()).resolves.toMatchObject({ error: "trails_unavailable" });
  });
});
