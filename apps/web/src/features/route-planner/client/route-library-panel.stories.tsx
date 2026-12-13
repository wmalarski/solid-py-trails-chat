import type { Meta, StoryObj } from "storybook-solidjs-vite";

import {
  createRoutePlannerHandlers,
  createRoutePlannerMockState,
} from "~/features/route-planner/worker/route-planner.mocks";

import { RouteLibraryPanel } from "./route-library-panel";
import { RouteWorkspaceProvider } from "./route-workspace-context";

const seededHandlers = createRoutePlannerHandlers();
const emptyState = createRoutePlannerMockState();
emptyState.routes = [];
emptyState.folders = [];
const emptyHandlers = createRoutePlannerHandlers(emptyState);

const meta = {
  title: "Web/Route Library",
  component: RouteLibraryPanel,
  args: {
    onOpenRoute: () => {},
    onNewRoute: () => {},
    onUseInChat: () => {},
    isInChatContext: () => false,
  },
  parameters: {
    msw: { handlers: seededHandlers },
  },
  render: () => (
    <div class="w-[32rem] max-w-full">
      <RouteLibraryPanel
        onOpenRoute={() => {}}
        onNewRoute={() => {}}
        onUseInChat={() => {}}
        isInChatContext={() => false}
      />
    </div>
  ),
} satisfies Meta<typeof RouteLibraryPanel>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Seed folders and routes, including an ungrouped route. */
export const Default: Story = {
  render: () => (
    <RouteWorkspaceProvider>
      <div class="w-[32rem] max-w-full">
        <RouteLibraryPanel
          onOpenRoute={() => {}}
          onNewRoute={() => {}}
          onUseInChat={() => {}}
          isInChatContext={() => false}
        />
      </div>
    </RouteWorkspaceProvider>
  ),
};

/** The empty library before the first route or folder is saved. */
export const Empty: Story = {
  parameters: {
    msw: { handlers: emptyHandlers },
  },
  render: () => (
    <RouteWorkspaceProvider>
      <div class="w-[32rem] max-w-full">
        <RouteLibraryPanel
          onOpenRoute={() => {}}
          onNewRoute={() => {}}
          onUseInChat={() => {}}
          isInChatContext={() => false}
        />
      </div>
    </RouteWorkspaceProvider>
  ),
};
