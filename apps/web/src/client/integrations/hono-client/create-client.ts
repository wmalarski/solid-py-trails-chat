import { hc } from "hono/client";
import type { AppType } from "../../../worker";

/** `base` defaults to the current origin; tests pass an absolute URL. */
export const createHonoClient = (base = "/") => {
  return hc<AppType>(base, {
    init: {
      // credentials: "include", // Required for sending cookies cross-origin
    },
  });
};

export type HonoClient = ReturnType<typeof createHonoClient>;
