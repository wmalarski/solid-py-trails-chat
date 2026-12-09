import { Hono } from "hono";
import type { Env } from "./env";

const app = new Hono<{ Bindings: Env }>()
  .get("/api/health", (context) => context.json({ ok: true }))
  .post("/api/chat", async (context) => {
    // TODO: authenticate, rate limit, and validate against chatRequestSchema.
    // Buffer the small JSON request; stream the service response straight back.
    const body = await context.req.text();

    return context.env.CHAT.fetch("https://chat.internal/chat", {
      method: "POST",
      headers: {
        "content-type": context.req.header("content-type") ?? "application/json",
      },
      body,
    });
  })
  .notFound((context) => context.json({ error: "not_found" }, 404));

export default app;

export type AppType = typeof app;
