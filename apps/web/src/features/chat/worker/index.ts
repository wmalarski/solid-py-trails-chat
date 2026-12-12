import { Hono } from "hono";

import {
  createBodyLimit,
  rejectCrossSiteRequests,
  requireJsonContentType,
} from "~/worker/request-guards";

import { MAX_CHAT_REQUEST_BYTES } from "./contract";
import { forwardChat } from "./handlers";

const chatBodyLimit = createBodyLimit({
  maxSize: MAX_CHAT_REQUEST_BYTES,
  error: "chat_request_too_large",
});

/**
 * `/api/chat` — validates the body and streams the Python service's SSE reply.
 *
 * The guards run in order: reject cross-site browsers, require JSON, then bound
 * the body before the handler buffers and parses it.
 */
const chat = new Hono<{ Bindings: Env }>().post(
  "/",
  rejectCrossSiteRequests,
  requireJsonContentType,
  chatBodyLimit,
  forwardChat,
);

export default chat;
