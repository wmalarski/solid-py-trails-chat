import { onSettled } from "solid-js";
import type { Meta, StoryObj } from "storybook-solidjs-vite";

import { MapViewProvider } from "~/features/map/client/view/map-view-context";
import type { NewRoutePoint } from "~/features/route-planner/client/workspace/route-planner-model";
import {
  RouteWorkspaceProvider,
  useRouteWorkspace,
} from "~/features/route-planner/client/workspace/route-workspace-context";
import type { RoutePlan } from "~/features/route-planner/worker/contract";
import { createRoutePlannerHandlers } from "~/features/route-planner/worker/route-planner.mocks";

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

const seededRoute: RoutePlan = {
  id: "route-story",
  name: "Giewont loop",
  folderId: "folder-alpine",
  points: points.map(({ key, name, detail, kind, coordinates }) => ({
    key,
    name,
    detail,
    kind,
    coordinates,
  })),
  geometry: null,
  done: false,
  visible: true,
  createdAt: "2026-01-01T08:00:00.000Z",
  updatedAt: "2026-01-01T08:00:00.000Z",
};

const SeededPanel = () => {
  const workspace = useRouteWorkspace();

  onSettled(() => workspace.openRoute(seededRoute));

  return <RoutePlannerPanel />;
};

const UnsavedPanel = () => {
  const workspace = useRouteWorkspace();

  onSettled(() => {
    workspace.openRoute(seededRoute);
    workspace.reverse();
  });

  return <RoutePlannerPanel />;
};

const NewRoutePanel = () => {
  const workspace = useRouteWorkspace();

  onSettled(() => {
    for (const point of points) {
      workspace.addPoint(point);
    }
  });

  return <RoutePlannerPanel />;
};

const routePlannerHandlers = createRoutePlannerHandlers();

const meta = {
  title: "Web/Route Planner",
  component: RoutePlannerPanel,
  parameters: {
    msw: { handlers: routePlannerHandlers },
  },
  render: () => (
    <div class="w-[32rem] max-w-full">
      <RoutePlannerPanel />
    </div>
  ),
} satisfies Meta<typeof RoutePlannerPanel>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The empty draft until the user adds a map point or opens a saved route. */
export const Empty: Story = {
  render: () => (
    <RouteWorkspaceProvider>
      <MapViewProvider>
        <div class="w-[32rem] max-w-full">
          <RoutePlannerPanel />
        </div>
      </MapViewProvider>
    </RouteWorkspaceProvider>
  ),
};

/** A saved route loaded into the planner; drag a row or use the arrows to reorder it. */
export const WithPoints: Story = {
  render: () => (
    <RouteWorkspaceProvider>
      <MapViewProvider>
        <div class="w-[32rem] max-w-full">
          <SeededPanel />
        </div>
      </MapViewProvider>
    </RouteWorkspaceProvider>
  ),
};

/** The unsaved-changes marker appears as soon as a point changes. */
export const Unsaved: Story = {
  render: () => (
    <RouteWorkspaceProvider>
      <MapViewProvider>
        <div class="w-[32rem] max-w-full">
          <UnsavedPanel />
        </div>
      </MapViewProvider>
    </RouteWorkspaceProvider>
  ),
};

/** A new route with points; Save opens the dialog that names it and files it. */
export const NewRoute: Story = {
  render: () => (
    <RouteWorkspaceProvider>
      <MapViewProvider>
        <div class="w-[32rem] max-w-full">
          <NewRoutePanel />
        </div>
      </MapViewProvider>
    </RouteWorkspaceProvider>
  ),
};
