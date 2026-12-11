import {
  parseChatEventJson,
  type ChatEvent,
  type ChatRequest,
} from "~/features/chat/worker/contract";
import type { HonoClient } from "~/integrations/hono-client/create-client";

/**
 * POSTs a chat request and yields every server-sent event as it arrives.
 *
 * The wire format is one JSON object per `data:` line. Keep the parser and the
 * Python emitter aligned with `packages/contracts/schema/chat.schema.json`.
 *
 * Returning an async iterable lets a reactive computation consume the stream
 * directly (`createProjection`), so a superseded run closes the iterator and
 * the `finally` below releases the response body.
 */
export async function* streamChatEvents(
  client: HonoClient,
  request: ChatRequest,
  signal?: AbortSignal,
): AsyncGenerator<ChatEvent> {
  const response = await client.api.chat.$post({ json: request }, { init: { signal } });

  if (!response.ok) {
    throw new Error(`Chat request failed (${response.status}).`);
  }

  if (!response.body) {
    throw new Error("Chat response had no body.");
  }

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";

  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) {
        break;
      }

      buffer += value;

      let boundary = buffer.indexOf("\n\n");
      while (boundary !== -1) {
        const frame = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);

        for (const line of frame.split("\n")) {
          if (!line.startsWith("data:")) {
            continue;
          }

          const data = line.slice("data:".length).trim();
          if (data.length === 0) {
            continue;
          }

          const event = parseChatEventJson(data);
          if (event) {
            yield event;
          }
        }

        boundary = buffer.indexOf("\n\n");
      }
    }
  } finally {
    // Also runs when the consumer stops early (a new question supersedes the
    // run), so a reply nobody reads does not keep the connection open.
    await reader.cancel().catch(() => {});
  }
}

/** Callback form of {@link streamChatEvents}, kept for callers that just collect events. */
export const streamChat = async (
  client: HonoClient,
  request: ChatRequest,
  onEvent: (event: ChatEvent) => void,
  signal?: AbortSignal,
) => {
  for await (const event of streamChatEvents(client, request, signal)) {
    onEvent(event);
  }
};
