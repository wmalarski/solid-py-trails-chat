import type { ChatEvent } from "@app/contracts";
import { http, HttpResponse } from "msw/http";

/**
 * MSW handlers for the `/api/chat` endpoint declared in `./index.ts`.
 *
 * The leading wildcard keeps the handler origin-agnostic: in Storybook the
 * request goes to the preview origin, while tests use `http://localhost`.
 */
export const CHAT_ENDPOINT = "*/api/chat";

/** Happy-path answer used by stories and tests unless they override it. */
export const defaultChatEvents: readonly ChatEvent[] = [
  { type: "delta", text: "The Alta Via 1 is best from late June to September. " },
  { type: "delta", text: "Book rifugi early; the popular ones fill months ahead." },
  { type: "done" },
];

const encoder = new TextEncoder();

/**
 * Builds the `text/event-stream` body the gateway returns for `/api/chat`.
 *
 * `chat-client.ts` reads raw `data:` frames from `fetch`, so this mirrors the
 * worker wire format instead of using `EventSource`/`msw/sse`.
 */
export const chatEventStream = (events: readonly ChatEvent[], init: ResponseInit = {}) => {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const event of events) {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
      }
      controller.close();
    },
  });

  const headers = new Headers(init.headers);
  headers.set("content-type", "text/event-stream");

  return new Response(body, {
    ...init,
    headers,
  });
};

/** Streams `events` from the mocked Worker route. */
export const chatHandler = (events: readonly ChatEvent[] = defaultChatEvents) =>
  http.post(CHAT_ENDPOINT, () => chatEventStream(events));

/** Mimics the Worker failing before it can stream an answer. */
export const chatErrorHandler = (status = 502, message = "upstream error") =>
  http.post(CHAT_ENDPOINT, () => new HttpResponse(message, { status }));

export const chatHandlers = [chatHandler()];
