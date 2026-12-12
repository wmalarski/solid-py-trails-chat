import { Hono } from "hono";
import { describe, expect, it } from "vite-plus/test";

import { createRequestTimeout } from "./middleware";

describe("createRequestTimeout", () => {
  it("returns a JSON 504 when a handler exceeds its budget", async () => {
    const app = new Hono()
      .use("*", createRequestTimeout(5))
      .get("/", () => new Promise<Response>(() => {}));

    const response = await app.request("/");

    expect(response.status).toBe(504);
    await expect(response.json()).resolves.toStrictEqual({ error: "gateway_timeout" });
  });
});
