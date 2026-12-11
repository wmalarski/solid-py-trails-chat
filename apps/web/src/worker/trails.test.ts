import { HttpResponse } from "msw";
import { http } from "msw/http";
import { describe, expect, it } from "vite-plus/test";
import { server } from "../test/server";
import app from "./index";
import { parseTrailBbox, trailCacheKey } from "./trails";

describe("parseTrailBbox", () => {
  it("parses a valid west,south,east,north box", () => {
    expect(parseTrailBbox("19.85,49.25,19.92,49.28")).toEqual({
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

describe("GET /api/health", () => {
  it("returns the contract-shaped liveness payload", async () => {
    const response = await app.request("/api/health");

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ ok: true });
  });
});

describe("GET /api/trails", () => {
  const overpassHandler = (payload: Record<string, unknown>) =>
    http.post("https://overpass-api.de/api/interpreter", () => HttpResponse.json(payload));

  it("rejects an invalid bbox before calling Overpass", async () => {
    const response = await app.request("/api/trails?bbox=nope");

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ error: "invalid_bbox" });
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
      { OVERPASS_URL: "https://overpass-api.de/api/interpreter" },
    );

    expect(response.status).toBe(200);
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
      { OVERPASS_URL: "https://overpass-api.de/api/interpreter" },
    );

    expect(response.status).toBe(502);
    await expect(response.json()).resolves.toMatchObject({ error: "trails_unavailable" });
  });
});

describe("POST /api/chat", () => {
  const chatRequest = { messages: [{ role: "user" as const, content: "Hello" }] };

  it("rejects an invalid body before calling the chat service", async () => {
    let called = false;

    const response = await app.request(
      "/api/chat",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ messages: [] }),
      },
      {
        CHAT: {
          fetch: () => {
            called = true;
            return Promise.resolve(new Response("unexpected"));
          },
        },
      } as unknown as Env,
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ error: "invalid_chat_request" });
    expect(called).toBe(false);
  });

  it("rejects malformed JSON before calling the chat service", async () => {
    let called = false;

    const response = await app.request(
      "/api/chat",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{",
      },
      {
        CHAT: {
          fetch: () => {
            called = true;
            return Promise.resolve(new Response("unexpected"));
          },
        },
      } as unknown as Env,
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ error: "invalid_chat_request" });
    expect(called).toBe(false);
  });

  it("forwards a validated body to the chat service as JSON", async () => {
    let forwarded: RequestInit | undefined;

    const response = await app.request(
      "/api/chat",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(chatRequest),
      },
      {
        CHAT: {
          fetch: (_input: RequestInfo | URL, init?: RequestInit) => {
            forwarded = init;
            return Promise.resolve(new Response("ok"));
          },
        },
      } as unknown as Env,
    );

    expect(response.status).toBe(200);
    expect(forwarded?.headers).toEqual({ "content-type": "application/json" });

    const body = forwarded?.body;
    expect(typeof body).toBe("string");
    expect(JSON.parse(body as string)).toEqual(chatRequest);
  });
});
