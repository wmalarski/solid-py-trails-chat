import { parseChatEvent, type ChatEvent, type ChatRequest } from "@app/contracts";
import type { HonoClient } from "../integrations/hono-client/create-client";

/**
 * POSTs a chat request and consumes the server-sent event stream.
 *
 * The wire format is one JSON object per `data:` line. Keep the parser and the
 * Python emitter aligned with `packages/contracts/schema/chat.schema.json`.
 */
export const streamChat = async (
  client: HonoClient,
  request: ChatRequest,
  onEvent: (event: ChatEvent) => void,
  signal?: AbortSignal,
) => {
  const response = await client.api.chat.$post({ json: request }, { init: { signal } });

  if (!response.ok) {
    throw new Error(`Chat request failed (${response.status}).`);
  }

  if (!response.body) {
    throw new Error("Chat response had no body.");
  }

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";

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

        const event = parseChatEvent(JSON.parse(data) as unknown);
        if (event) {
          onEvent(event);
        }
      }

      boundary = buffer.indexOf("\n\n");
    }
  }
};
