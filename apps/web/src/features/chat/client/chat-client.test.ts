import { http } from "msw/http";
import { describe, expect, it } from "vite-plus/test";

import {
  CHAT_ENDPOINT,
  chatErrorHandler,
  chatEventStream,
  defaultChatEvents,
} from "~/features/chat/worker/chat.mocks";
import type { ChatEvent, ChatMessage } from "~/features/chat/worker/contract";
import { createHonoClient } from "~/integrations/hono-client/create-client";
import { server } from "~/test/server";

import { streamChat } from "./chat-client";

const client = createHonoClient("http://localhost");
const messages: ChatMessage[] = [{ role: "user", content: "Which trail is best for a rainy day?" }];

const collectEvents = async () => {
  const events: ChatEvent[] = [];
  await streamChat(client, { messages }, (event) => events.push(event));
  return events;
};

describe("streamChat", () => {
  it("posts the conversation and forwards every SSE event", async () => {
    let requestBody: unknown;

    server.use(
      http.post(CHAT_ENDPOINT, async ({ request }) => {
        requestBody = await request.json();
        return chatEventStream(defaultChatEvents);
      }),
    );

    await expect(collectEvents()).resolves.toStrictEqual(defaultChatEvents);
    expect(requestBody).toStrictEqual({ messages });
  });

  it("throws when the worker responds with an error", async () => {
    server.use(chatErrorHandler());

    await expect(collectEvents()).rejects.toThrow("Chat request failed (502).");
  });
});
