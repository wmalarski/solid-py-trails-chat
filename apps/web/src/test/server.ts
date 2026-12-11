import { setupServer } from "msw/node";
import { chatHandlers } from "../features/chat/worker/chat.mocks";

/** Node.js interception shared by the Vitest setup and individual tests. */
export const server = setupServer(...chatHandlers);
