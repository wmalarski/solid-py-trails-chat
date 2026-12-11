import * as v from "valibot";

/**
 * Wire contract between the gateway Worker, the Solid client, and the Python
 * chat service. Keep `schema/chat.schema.json` and
 * `services/chat-python/src/contracts.py` in step with this file.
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

/** Request body as sent over the wire: JSON text validated in one pipe. */
export const chatRequestJsonSchema = v.pipe(v.string(), v.parseJson(), chatRequestSchema);

/** One SSE `data:` payload as sent over the wire: JSON text validated in one pipe. */
export const chatEventJsonSchema = v.pipe(v.string(), v.parseJson(), chatEventSchema);

export type ChatRole = v.InferOutput<typeof chatRoleSchema>;
export type ChatMessage = v.InferOutput<typeof chatMessageSchema>;
export type ChatRequest = v.InferOutput<typeof chatRequestSchema>;
export type ChatDeltaEvent = v.InferOutput<typeof chatDeltaEventSchema>;
export type ChatDoneEvent = v.InferOutput<typeof chatDoneEventSchema>;
export type ChatErrorEvent = v.InferOutput<typeof chatErrorEventSchema>;
export type ChatEvent = v.InferOutput<typeof chatEventSchema>;

/** Parse one already-decoded SSE payload, returning `null` for unknown events. */
export const parseChatEvent = (input: unknown): ChatEvent | null => {
  const result = v.safeParse(chatEventSchema, input);
  return result.success ? result.output : null;
};

/** Parse one raw SSE `data:` payload, returning `null` for unknown events. */
export const parseChatEventJson = (input: string): ChatEvent | null => {
  const result = v.safeParse(chatEventJsonSchema, input);
  return result.success ? result.output : null;
};

/** Parse a raw `/api/chat` request body, returning `null` when it is invalid. */
export const parseChatRequestJson = (input: string): ChatRequest | null => {
  const result = v.safeParse(chatRequestJsonSchema, input);
  return result.success ? result.output : null;
};
