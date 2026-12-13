import type { Meta, StoryObj } from "storybook-solidjs-vite";

import { chatErrorHandler, chatHandler } from "~/features/chat/worker/chat.mocks";
import { MapViewProvider } from "~/features/map/client/view/map-view-context";
import { RouteWorkspaceProvider } from "~/features/route-planner/client/workspace/route-workspace-context";
import { createRoutePlannerHandlers } from "~/features/route-planner/worker/route-planner.mocks";
import { WorkspaceTabProvider } from "~/features/workspace/client/workspace-tab-context";

import { ChatRouteSelectionProvider } from "./chat-route-selection";
import { ChatView } from "./chat-view";

/**
 * `ChatView` talks to `/api/chat` through the Hono client. MSW intercepts that
 * request in the browser, so stories exercise the real client without booting
 * the gateway Worker.
 *
 * `useI18n()` is satisfied by the `withI18n` preview decorator.
 */
const meta = {
  title: "Web/Chat View",
  component: ChatView,
  parameters: {
    msw: { handlers: [...createRoutePlannerHandlers(), chatHandler()] },
  },
  render: () => (
    <RouteWorkspaceProvider>
      <ChatRouteSelectionProvider>
        <MapViewProvider>
          <WorkspaceTabProvider>
            <main class="mx-auto w-full max-w-2xl py-4">
              <ChatView />
            </main>
          </WorkspaceTabProvider>
        </MapViewProvider>
      </ChatRouteSelectionProvider>
    </RouteWorkspaceProvider>
  ),
} satisfies Meta<typeof ChatView>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Type a question and submit it to see the streamed reply. */
export const Default: Story = {};

export const GatewayError: Story = {
  parameters: {
    msw: { handlers: [...createRoutePlannerHandlers(), chatErrorHandler()] },
  },
};
