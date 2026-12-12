import type { Meta, StoryObj } from "storybook-solidjs-vite";

import { RoutePlannerProvider } from "./route-planner-context";
import type { NewRoutePoint } from "./route-planner-model";
import { RoutePlannerPanel } from "./route-planner-panel";

const points: NewRoutePoint[] = [
  {
    key: "place:mountain_peak:101",
    name: "Giewont",
    detail: "Mountain peak · 1894 m",
    kind: "place",
    coordinates: [19.8972, 49.2513],
  },
  {
    key: "place:poi:202",
    name: "Kondracka Kopa",
    detail: "Viewpoint · 1620 m",
    kind: "place",
    coordinates: [19.9275, 49.2331],
  },
  {
    key: "custom:19.95000,49.22000",
    name: "Point on map",
    detail: "49.22000° N, 19.95000° E",
    kind: "custom",
    coordinates: [19.95, 49.22],
  },
];

const meta = {
  title: "Web/Route Planner",
  component: RoutePlannerPanel,
  render: () => (
    <div class="w-[32rem] max-w-full">
      <RoutePlannerPanel />
    </div>
  ),
} satisfies Meta<typeof RoutePlannerPanel>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The empty state until the user adds a map point. */
export const Empty: Story = {
  render: () => (
    <div class="w-[32rem] max-w-full">
      <RoutePlannerPanel />
    </div>
  ),
};

/** A populated route; drag a row or use the arrow buttons to reorder it. */
export const WithPoints: Story = {
  render: () => (
    <RoutePlannerProvider sourcePoints={points}>
      <div class="w-[32rem] max-w-full">
        <RoutePlannerPanel />
      </div>
    </RoutePlannerProvider>
  ),
};
