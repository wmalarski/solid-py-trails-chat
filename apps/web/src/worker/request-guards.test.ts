import { Hono } from "hono";
import { describe, expect, it } from "vite-plus/test";

import {
  createBodyLimit,
  createCrossSiteGuard,
  isJsonContentType,
  rejectCrossSiteRequests,
  requireJsonContentType,
} from "./request-guards";

describe("isJsonContentType", () => {
  it("accepts JSON with parameters and rejects other media types", () => {
    expect(isJsonContentType("application/json")).toBe(true);
    expect(isJsonContentType("Application/JSON; charset=utf-8")).toBe(true);
    expect(isJsonContentType("application/ld+json")).toBe(false);
    expect(isJsonContentType("text/plain")).toBe(false);
    expect(isJsonContentType(undefined)).toBe(false);
  });
});

describe("requireJsonContentType", () => {
  const app = new Hono().post("/", requireJsonContentType, (context) => context.text("ok"));

  it("accepts JSON with parameters", async () => {
    const response = await app.request("/", {
      method: "POST",
      headers: { "content-type": "application/json; charset=utf-8" },
      body: "{}",
    });

    expect(response.status).toBe(200);
  });

  it("returns a JSON 415 for another media type", async () => {
    const response = await app.request("/", {
      method: "POST",
      headers: { "content-type": "text/plain" },
      body: "{}",
    });

    expect(response.status).toBe(415);
    await expect(response.json()).resolves.toStrictEqual({ error: "unsupported_media_type" });
  });
});

describe("createCrossSiteGuard", () => {
  const createApp = (guard = rejectCrossSiteRequests) =>
    new Hono()
      .get("/", guard, (context) => context.text("ok"))
      .post("/", guard, (context) => context.text("ok"));

  it("rejects a mismatched Origin", async () => {
    const response = await createApp().request("/", {
      method: "POST",
      headers: { origin: "https://evil.example" },
    });

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toStrictEqual({ error: "cross_site_request" });
  });

  it("rejects a disallowed Sec-Fetch-Site", async () => {
    const response = await createApp().request("/", {
      method: "POST",
      headers: { "sec-fetch-site": "cross-site" },
    });

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toStrictEqual({ error: "cross_site_request" });
  });

  it("allows same-origin requests and requests without fetch metadata", async () => {
    const sameOrigin = await createApp().request("/", {
      method: "POST",
      headers: {
        origin: "http://localhost",
        "sec-fetch-site": "same-origin",
      },
    });
    const noMetadata = await createApp().request("/", { method: "POST" });

    expect(sameOrigin.status).toBe(200);
    expect(noMetadata.status).toBe(200);
  });

  it("ignores safe methods", async () => {
    const response = await createApp().request("/", {
      headers: {
        origin: "https://evil.example",
        "sec-fetch-site": "cross-site",
      },
    });

    expect(response.status).toBe(200);
  });

  it("supports custom allowed sites, origin checks, and error codes", async () => {
    const trusted = createCrossSiteGuard({
      allowedSecFetchSites: ["same-origin"],
      isAllowedOrigin: (origin) => origin === "https://trusted.example",
      error: "forbidden_origin",
    });
    const app = createApp(trusted);

    const allowed = await app.request("/", {
      method: "POST",
      headers: { origin: "https://trusted.example" },
    });
    const rejected = await app.request("/", {
      method: "POST",
      headers: { "sec-fetch-site": "none" },
    });

    expect(allowed.status).toBe(200);
    expect(rejected.status).toBe(403);
    await expect(rejected.json()).resolves.toStrictEqual({ error: "forbidden_origin" });
  });
});

describe("createBodyLimit", () => {
  it("returns a JSON 413 with the default error code", async () => {
    const app = new Hono().post("/", createBodyLimit({ maxSize: 10 }), (context) =>
      context.text("ok"),
    );

    const response = await app.request("/", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "x".repeat(11),
    });

    expect(response.status).toBe(413);
    await expect(response.json()).resolves.toStrictEqual({ error: "payload_too_large" });
  });

  it("uses a custom error code and allows a body at the limit", async () => {
    const app = new Hono().post(
      "/",
      createBodyLimit({ maxSize: 10, error: "request_too_large" }),
      (context) => context.text("ok"),
    );

    const response = await app.request("/", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "x".repeat(10),
    });

    expect(response.status).toBe(200);
  });
});
