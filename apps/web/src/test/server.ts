import { setupServer } from "msw/node";

import { chatHandlers } from "~/features/chat/worker/chat.mocks";
import { trailHandlers } from "~/features/map/client/data/trails.mocks";
import { routePlannerHandlers } from "~/features/route-planner/worker/route-planner.mocks";

/** Node.js interception shared by the Vitest setup and individual tests. */
export const server = setupServer(...chatHandlers, ...trailHandlers(), ...routePlannerHandlers);
