import { createJSXDecorator, type Meta, type StoryObj } from "storybook-solidjs-vite";

import {
  trailEmptyHandler,
  trailErrorHandler,
  trailHandlers,
  trailLoadingHandler,
} from "./data/trails.mocks";
import { TrailMap } from "./trail-map";

/**
 * `TrailMap` fetches its GeoJSON and lazily imports MapLibre, so these stories
 * exercise the real loading → ready transition instead of a static mock. MSW
 * intercepts the data request and serves the checked-in demo extract; the
 * basemap and terrain still come from their public tile URLs.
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

const meta = {
  title: "Web/Trail Map",
  component: TrailMap,
  parameters: {
    msw: { handlers: trailHandlers() },
  },
  decorators: [withMapFrame],
} satisfies Meta<typeof TrailMap>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * Ready state with the demo routes fitted to the viewport. Wait for the loading
 * overlay to clear before capturing a screenshot; MapLibre and the tile
 * requests take a moment after the GeoJSON arrives.
 */
export const Default: Story = {};

/** Keeps the GeoJSON request pending, so the loading overlay stays visible. */
export const Loading: Story = {
  parameters: {
    msw: { handlers: trailHandlers(trailLoadingHandler()) },
  },
};

/** The data request fails, which shows the error overlay instead of the map. */
export const Error: Story = {
  parameters: {
    msw: { handlers: trailHandlers(trailErrorHandler()) },
  },
};

/** Ready with no routes: the map renders, but the route legend stays hidden. */
export const NoRoutes: Story = {
  parameters: {
    msw: { handlers: trailHandlers(trailEmptyHandler()) },
  },
};

/**
 * The width of the map column beside the chat on large screens. Below the `sm`
 * breakpoint the legend drops its text labels and shows only colour swatches.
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
