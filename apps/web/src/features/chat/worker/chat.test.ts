import { MAX_CHAT_MESSAGE_CHARS, MAX_CHAT_MESSAGES, MAX_CHAT_ROUTES } from "@app/contracts";
import { describe, expect, it } from "vite-plus/test";

import { createTestEnv } from "~/test/env";
import app from "~/worker";

import { MAX_CHAT_REQUEST_BYTES } from "./contract";

/** Env whose chat service records whether the gateway forwarded the request. */
const createUncalledChatEnv = () => {
  let called = false;

  const env = createTestEnv({
    CHAT: {
      fetch: () => {
        called = true;
        return Promise.resolve(new Response("unexpected"));
      },
    },
  });

  return { env, wasCalled: () => called };
};

describe("POST /api/chat", () => {
  const chatRequest = { messages: [{ role: "user" as const, content: "Hello" }] };

  const routeContext = {
    id: "route-alta-via-1",
    name: "Alta Via 1",
    done: false,
    points: [
      {
        name: "Giewont",
        detail: null,
        kind: "place" as const,
        coordinates: [19.8972, 49.2513] as [number, number],
      },
    ],
  };

  it("rejects an invalid body before calling the chat service", async () => {
    const { env, wasCalled } = createUncalledChatEnv();

    const response = await app.request(
      "/api/chat",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ messages: [] }),
      },
      env,
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toStrictEqual({ error: "invalid_chat_request" });
    expect(wasCalled()).toBe(false);
  });

  it("rejects malformed JSON before calling the chat service", async () => {
    const { env, wasCalled } = createUncalledChatEnv();

    const response = await app.request(
      "/api/chat",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{",
      },
      env,
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toStrictEqual({ error: "invalid_chat_request" });
    expect(wasCalled()).toBe(false);
  });

  it("rejects a non-JSON content type before reading the body", async () => {
    const { env, wasCalled } = createUncalledChatEnv();

    const response = await app.request(
      "/api/chat",
      {
        method: "POST",
        headers: { "content-type": "application/xml" },
        body: "<messages />",
      },
      env,
    );

    expect(response.status).toBe(415);
    await expect(response.json()).resolves.toStrictEqual({ error: "unsupported_media_type" });
    expect(wasCalled()).toBe(false);
  });

  it("rejects a cross-origin browser request", async () => {
    const { env, wasCalled } = createUncalledChatEnv();

    const response = await app.request(
      "/api/chat",
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "https://evil.example",
        },
        body: JSON.stringify(chatRequest),
      },
      env,
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toStrictEqual({ error: "cross_site_request" });
    expect(wasCalled()).toBe(false);
  });

  it("rejects a request the browser marks as cross-site", async () => {
    const { env, wasCalled } = createUncalledChatEnv();

    const response = await app.request(
      "/api/chat",
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "sec-fetch-site": "cross-site",
        },
        body: JSON.stringify(chatRequest),
      },
      env,
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toStrictEqual({ error: "cross_site_request" });
    expect(wasCalled()).toBe(false);
  });

  it("rejects a body over the total-request limit before buffering it", async () => {
    const { env, wasCalled } = createUncalledChatEnv();

    const response = await app.request(
      "/api/chat",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          messages: [{ role: "user", content: "x".repeat(MAX_CHAT_REQUEST_BYTES) }],
        }),
      },
      env,
    );

    expect(response.status).toBe(413);
    await expect(response.json()).resolves.toStrictEqual({ error: "chat_request_too_large" });
    expect(wasCalled()).toBe(false);
  });

  it("rejects more messages than the message-count limit", async () => {
    const { env, wasCalled } = createUncalledChatEnv();

    const messages = Array.from({ length: MAX_CHAT_MESSAGES + 1 }, () => ({
      role: "user" as const,
      content: "Hello",
    }));

    const response = await app.request(
      "/api/chat",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ messages }),
      },
      env,
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toStrictEqual({ error: "invalid_chat_request" });
    expect(wasCalled()).toBe(false);
  });

  it("rejects message content over the content-length limit", async () => {
    const { env, wasCalled } = createUncalledChatEnv();

    const response = await app.request(
      "/api/chat",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          messages: [{ role: "user", content: "x".repeat(MAX_CHAT_MESSAGE_CHARS + 1) }],
        }),
      },
      env,
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toStrictEqual({ error: "invalid_chat_request" });
    expect(wasCalled()).toBe(false);
  });

  it("forwards a validated body to the chat service as JSON", async () => {
    let forwarded: RequestInit | undefined;

    const response = await app.request(
      "/api/chat",
      {
        method: "POST",
        headers: {
          "content-type": "application/json; charset=utf-8",
          origin: "http://localhost",
          "sec-fetch-site": "same-origin",
        },
        body: JSON.stringify(chatRequest),
      },
      createTestEnv({
        CHAT: {
          fetch: (_input: RequestInfo | URL, init?: RequestInit) => {
            forwarded = init;
            return Promise.resolve(new Response("ok"));
          },
        },
      }),
    );

    expect(response.status).toBe(200);
    expect(forwarded?.headers).toStrictEqual({ "content-type": "application/json" });

    const body = forwarded?.body;
    expect(typeof body).toBe("string");
    expect(JSON.parse(body as string)).toStrictEqual(chatRequest);
  });

  it("forwards selected route context with the messages", async () => {
    let forwarded: RequestInit | undefined;
    const request = { ...chatRequest, routes: [routeContext] };

    const response = await app.request(
      "/api/chat",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(request),
      },
      createTestEnv({
        CHAT: {
          fetch: (_input: RequestInfo | URL, init?: RequestInit) => {
            forwarded = init;
            return Promise.resolve(new Response("ok"));
          },
        },
      }),
    );

    expect(response.status).toBe(200);
    expect(JSON.parse(forwarded?.body as string)).toStrictEqual(request);
  });

  it("rejects an invalid route context before calling the chat service", async () => {
    const { env, wasCalled } = createUncalledChatEnv();

    const response = await app.request(
      "/api/chat",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          messages: chatRequest.messages,
          routes: [{ ...routeContext, points: [{ ...routeContext.points[0], kind: "unknown" }] }],
        }),
      },
      env,
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toStrictEqual({ error: "invalid_chat_request" });
    expect(wasCalled()).toBe(false);
  });

  it("rejects more route contexts than the limit", async () => {
    const { env, wasCalled } = createUncalledChatEnv();

    const response = await app.request(
      "/api/chat",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          messages: chatRequest.messages,
          routes: Array.from({ length: MAX_CHAT_ROUTES + 1 }, (_, index) => ({
            ...routeContext,
            id: `route-${index}`,
          })),
        }),
      },
      env,
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toStrictEqual({ error: "invalid_chat_request" });
    expect(wasCalled()).toBe(false);
  });

  it("accepts message content exactly at the content-length limit", async () => {
    let called = false;

    const response = await app.request(
      "/api/chat",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          messages: [{ role: "user", content: "x".repeat(MAX_CHAT_MESSAGE_CHARS) }],
        }),
      },
      createTestEnv({
        CHAT: {
          fetch: () => {
            called = true;
            return Promise.resolve(new Response("ok"));
          },
        },
      }),
    );

    expect(response.status).toBe(200);
    expect(called).toBe(true);
  });
});
