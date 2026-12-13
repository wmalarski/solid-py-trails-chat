import type { Meta, StoryObj } from "storybook-solidjs-vite";

import { ChatRouteSelectionProvider } from "~/features/chat/client/chat-route-selection";
import { MapViewProvider } from "~/features/map/client/view/map-view-context";
import { RouteWorkspaceProvider } from "~/features/route-planner/client/workspace/route-workspace-context";
import {
  createRoutePlannerHandlers,
  createRoutePlannerMockState,
} from "~/features/route-planner/worker/route-planner.mocks";
import { WorkspaceTabProvider } from "~/features/workspace/client/workspace-tab-context";

import { RouteLibraryPanel } from "./route-library-panel";

const seededHandlers = createRoutePlannerHandlers();
const emptyState = createRoutePlannerMockState();
emptyState.routes = [];
emptyState.folders = [];
const emptyHandlers = createRoutePlannerHandlers(emptyState);

/** The panel reads the tab and chat selection from the app-level contexts. */
const LibraryStory = () => (
  <WorkspaceTabProvider initialTab="routes">
    <RouteWorkspaceProvider>
      <ChatRouteSelectionProvider>
        <MapViewProvider>
          <div class="w-[32rem] max-w-full">
            <RouteLibraryPanel />
          </div>
        </MapViewProvider>
      </ChatRouteSelectionProvider>
    </RouteWorkspaceProvider>
  </WorkspaceTabProvider>
);

const meta = {
  title: "Web/Route Library",
  component: RouteLibraryPanel,
  parameters: {
    msw: { handlers: seededHandlers },
  },
  render: () => <LibraryStory />,
} satisfies Meta<typeof RouteLibraryPanel>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Seed folders and routes, including an ungrouped route. */
export const Default: Story = {};

/** The empty library before the first route or folder is saved. */
export const Empty: Story = {
  parameters: {
    msw: { handlers: emptyHandlers },
  },
};
