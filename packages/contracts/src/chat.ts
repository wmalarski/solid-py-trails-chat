import * as v from "valibot";

/**
 * Wire contract between the gateway Worker and the Python chat service.
 *
 * The gateway and the Solid client exchange the same payloads, but the
 * client-facing HTTP framing (raw JSON text and SSE `data:` lines) lives next to
 * the route in `apps/web/src/features/chat/worker/contract.ts`. Keep
 * `schema/chat.schema.json` and `services/chat-python/src/contracts.py` in step
 * with this file.
 */

export const chatRoleSchema = v.picklist(["user", "assistant"]);

export const chatMessageSchema = v.object({
  role: chatRoleSchema,
  content: v.pipe(v.string(), v.minLength(1)),
});

export const chatRequestSchema = v.object({
  messages: v.pipe(v.array(chatMessageSchema), v.minLength(1)),
});

export const chatDeltaEventSchema = v.object({
  type: v.literal("delta"),
  text: v.string(),
});

export const chatDoneEventSchema = v.object({
  type: v.literal("done"),
});

export const chatErrorEventSchema = v.object({
  type: v.literal("error"),
  message: v.string(),
});

export const chatEventSchema = v.variant("type", [
  chatDeltaEventSchema,
  chatDoneEventSchema,
  chatErrorEventSchema,
]);

export type ChatRole = v.InferOutput<typeof chatRoleSchema>;
export type ChatMessage = v.InferOutput<typeof chatMessageSchema>;
export type ChatRequest = v.InferOutput<typeof chatRequestSchema>;
export type ChatDeltaEvent = v.InferOutput<typeof chatDeltaEventSchema>;
export type ChatDoneEvent = v.InferOutput<typeof chatDoneEventSchema>;
export type ChatErrorEvent = v.InferOutput<typeof chatErrorEventSchema>;
export type ChatEvent = v.InferOutput<typeof chatEventSchema>;
