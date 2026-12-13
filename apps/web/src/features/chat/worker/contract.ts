import type { ChatEvent, ChatMessage, ChatRequest, ChatRoute } from "@app/contracts";
import { chatEventSchema, chatRequestSchema } from "@app/contracts";
import * as v from "valibot";

/**
 * Client ⇄ gateway contract for `POST /api/chat`.
 *
 * The payload schemas come from `@app/contracts` because the gateway forwards
 * the body to the Python service and relays its events unchanged. The HTTP
 * framing — raw JSON request text and one SSE `data:` line per event — belongs
 * to the client-facing route and lives here with the handler.
 */
export type { ChatEvent, ChatMessage, ChatRequest, ChatRoute };

/**
 * Hard cap on the raw `/api/chat` body, enforced by `bodyLimit` before the
 * handler buffers it. The schema caps message count and per-message content;
 * this byte ceiling also bounds JSON framing and escaping overhead.
 */
export const MAX_CHAT_REQUEST_BYTES = 256 * 1024;

/** Request body as sent over the wire: JSON text validated in one pipe. */
const chatRequestJsonSchema = v.pipe(v.string(), v.parseJson(), chatRequestSchema);

/** One SSE `data:` payload as sent over the wire: JSON text validated in one pipe. */
const chatEventJsonSchema = v.pipe(v.string(), v.parseJson(), chatEventSchema);

/** Parse a raw `/api/chat` request body, returning `null` when it is invalid. */
export const parseChatRequestJson = (input: string): ChatRequest | null => {
  const result = v.safeParse(chatRequestJsonSchema, input);
  return result.success ? result.output : null;
};

/** Parse one raw SSE `data:` payload, returning `null` for unknown events. */
export const parseChatEventJson = (input: string): ChatEvent | null => {
  const result = v.safeParse(chatEventJsonSchema, input);
  return result.success ? result.output : null;
};
