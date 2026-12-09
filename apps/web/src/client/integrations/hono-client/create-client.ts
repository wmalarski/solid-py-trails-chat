import { hc } from "hono/client";
import type { AppType } from "../../../worker";

export const createHonoClient = () => {
  return hc<AppType>("/", {
    init: {
      // credentials: "include", // Required for sending cookies cross-origin
    },
  });
};

export type HonoClient = ReturnType<typeof createHonoClient>;
