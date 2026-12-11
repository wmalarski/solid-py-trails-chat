import { Hono } from "hono";
import { forwardChat } from "./handlers";

/** `/api/chat` — validates the body and streams the Python service's SSE reply. */
const chat = new Hono<{ Bindings: Env }>().post("/", forwardChat);

export default chat;
