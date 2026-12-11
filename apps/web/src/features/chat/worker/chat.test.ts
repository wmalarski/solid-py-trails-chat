import { describe, expect, it } from "vite-plus/test";
import { createTestEnv } from "~/test/env";
import app from "~/worker";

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
      createTestEnv({
        CHAT: {
          fetch: () => {
            called = true;
            return Promise.resolve(new Response("unexpected"));
          },
        },
      }),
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
      createTestEnv({
        CHAT: {
          fetch: () => {
            called = true;
            return Promise.resolve(new Response("unexpected"));
          },
        },
      }),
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
    expect(forwarded?.headers).toEqual({ "content-type": "application/json" });

    const body = forwarded?.body;
    expect(typeof body).toBe("string");
    expect(JSON.parse(body as string)).toEqual(chatRequest);
  });
});
