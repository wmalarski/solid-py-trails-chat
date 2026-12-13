import type { Meta, StoryObj } from "storybook-solidjs-vite";
import { createJSXDecorator } from "storybook-solidjs-vite";

import { ChatRouteSelectionProvider } from "~/features/chat/client/chat-route-selection";
import { MapViewProvider } from "~/features/map/client/view/map-view-context";
import { RouteWorkspaceProvider } from "~/features/route-planner/client/workspace/route-workspace-context";
import { WorkspaceTabProvider } from "~/features/workspace/client/workspace-tab-context";

import {
  trailEmptyHandler,
  trailErrorHandler,
  trailHandlers,
  trailLoadingHandler,
} from "./data/trails.mocks";
import { TrailMap } from "./trail-map";

/**
 * `TrailMap` lazily imports MapLibre and loads trails per viewport tile, so
 * these stories exercise the real loading → ready transition instead of a
 * static mock. MSW intercepts the tile requests and serves the checked-in demo
 * extract; the basemap and terrain still come from their public tile URLs.
 *
 * The app's layout gives the map a height. Storybook's canvas does not, so the
 * decorator supplies one, and `withI18n` from the preview provides the strings
 * used by the header, legend, status overlay, and popups.
 *
 * The map page will sit behind auth later; rendering `TrailMap` directly keeps
 * visual debugging and AI screenshots independent of the login flow.
 */
const withMapFrame = createJSXDecorator((Story) => (
  <div class="mx-auto h-[min(80dvh,720px)] min-h-96 w-full max-w-5xl">
    <Story />
  </div>
));

const withWorkspace = createJSXDecorator((Story) => (
  <RouteWorkspaceProvider>
    <ChatRouteSelectionProvider>
      <WorkspaceTabProvider>
        <MapViewProvider>
          <Story />
        </MapViewProvider>
      </WorkspaceTabProvider>
    </ChatRouteSelectionProvider>
  </RouteWorkspaceProvider>
));

const meta = {
  title: "Web/Trail Map",
  component: TrailMap,
  parameters: {
    msw: { handlers: trailHandlers() },
  },
  decorators: [withWorkspace, withMapFrame],
} satisfies Meta<typeof TrailMap>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * Ready state with the demo routes loaded for the initial viewport. Wait for
 * the loading overlay to clear before capturing a screenshot; MapLibre and the
 * tile requests take a moment after the first viewport settles.
 */
export const Default: Story = {};

/** Keeps the tile requests pending, so the trail loading notice stays visible. */
export const Loading: Story = {
  parameters: {
    msw: { handlers: trailHandlers(trailLoadingHandler()) },
  },
};

/**
 * Every tile request fails. The map stays usable and shows a small non-blocking
 * trail notice instead of the full-page map error.
 */
export const Error: Story = {
  parameters: {
    msw: { handlers: trailHandlers(trailErrorHandler()) },
  },
};

/** Ready with no routes: the map renders and the legend reports a zero count. */
export const NoRoutes: Story = {
  parameters: {
    msw: { handlers: trailHandlers(trailEmptyHandler()) },
  },
};

/**
 * The width of the map column beside the chat on large screens. Below the `sm`
 * breakpoint the legend drops its text labels and shows only the route and
 * marker swatches.
 */
export const ChatColumn: Story = {
  decorators: [
    createJSXDecorator((Story) => (
      <div class="h-full w-[32rem] max-w-full">
        <Story />
      </div>
    )),
  ],
};
