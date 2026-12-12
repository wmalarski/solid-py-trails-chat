import { setupServer } from "msw/node";

import { chatHandlers } from "~/features/chat/worker/chat.mocks";
import { trailHandlers } from "~/features/map/client/data/trails.mocks";

/** Node.js interception shared by the Vitest setup and individual tests. */
export const server = setupServer(...chatHandlers, ...trailHandlers());
