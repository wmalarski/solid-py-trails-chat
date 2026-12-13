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

/**
 * Request-size limits, enforced by both the gateway schema and the Python
 * models. The gateway additionally caps the raw body bytes with the shared
 * `createBodyLimit` request guard; these limits keep a single conversation
 * within a predictable model context and payload size.
 */
export const MAX_CHAT_MESSAGES = 50;
export const MAX_CHAT_MESSAGE_CHARS = 4000;

/** Most saved routes a question may use as context. */
export const MAX_CHAT_ROUTES = 5;

/** Most stops one route may contribute to the context. */
export const MAX_CHAT_ROUTE_POINTS = 200;

/** Longest route name accepted in the context, matching the planner. */
export const MAX_CHAT_ROUTE_NAME_CHARS = 120;

export const chatRoleSchema = v.picklist(["user", "assistant"]);

export const chatMessageSchema = v.object({
  role: chatRoleSchema,
  content: v.pipe(v.string(), v.minLength(1), v.maxLength(MAX_CHAT_MESSAGE_CHARS)),
});

/** One ordered stop the model may reference while answering. */
export const chatRoutePointSchema = v.object({
  name: v.string(),
  detail: v.nullable(v.string()),
  kind: v.picklist(["place", "endpoint", "custom"]),
  /** `[longitude, latitude]`, matching GeoJSON axis order. */
  coordinates: v.tuple([
    v.pipe(v.number(), v.finite(), v.minValue(-180), v.maxValue(180)),
    v.pipe(v.number(), v.finite(), v.minValue(-90), v.maxValue(90)),
  ]),
});

/** A saved route selected as context for one chat turn. */
export const chatRouteSchema = v.object({
  id: v.pipe(v.string(), v.minLength(1)),
  name: v.pipe(v.string(), v.minLength(1), v.maxLength(MAX_CHAT_ROUTE_NAME_CHARS)),
  done: v.boolean(),
  points: v.pipe(v.array(chatRoutePointSchema), v.maxLength(MAX_CHAT_ROUTE_POINTS)),
});

/** Routes the user attached to the question, limited by {@link MAX_CHAT_ROUTES}. */
export const chatRouteListSchema = v.pipe(v.array(chatRouteSchema), v.maxLength(MAX_CHAT_ROUTES));

export const chatRequestSchema = v.object({
  messages: v.pipe(v.array(chatMessageSchema), v.minLength(1), v.maxLength(MAX_CHAT_MESSAGES)),
  routes: v.optional(chatRouteListSchema),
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
export type ChatRoutePoint = v.InferOutput<typeof chatRoutePointSchema>;
export type ChatRoute = v.InferOutput<typeof chatRouteSchema>;
export type ChatRequest = v.InferOutput<typeof chatRequestSchema>;
export type ChatDeltaEvent = v.InferOutput<typeof chatDeltaEventSchema>;
export type ChatDoneEvent = v.InferOutput<typeof chatDoneEventSchema>;
export type ChatErrorEvent = v.InferOutput<typeof chatErrorEventSchema>;
export type ChatEvent = v.InferOutput<typeof chatEventSchema>;
