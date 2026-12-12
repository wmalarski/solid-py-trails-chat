import { createFactory } from "hono/factory";

import { parseChatRequestJson } from "./contract";

/** Handlers written outside the router still see `Env` through the factory. */
const factory = createFactory<{ Bindings: Env }>();

/**
 * Forwards a validated chat request to the Python service.
 *
 * TODO: authenticate. Rate limiting is handled by the gateway's
 * `apiRateLimiter` middleware.
 *
 * Buffer the small JSON request so Valibot can parse and validate it before it
 * reaches the Python service; stream the service response straight back.
 */
export const forwardChat = factory.defineHandler(async (context) => {
  const request = parseChatRequestJson(await context.req.text());

  if (!request) {
    return context.json({ error: "invalid_chat_request" }, 400);
  }

  return context.env.CHAT.fetch("https://chat.internal/chat", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(request),
  });
});
