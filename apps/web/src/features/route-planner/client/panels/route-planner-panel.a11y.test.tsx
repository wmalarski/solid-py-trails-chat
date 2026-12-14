import type { JSX } from "@solidjs/web";
import { expectNoA11yViolations } from "@ui/test/a11y";
import { onSettled } from "solid-js";
import { describe, expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser/context";

import { MapViewProvider } from "~/features/map/client/view/map-view-context";
import type { RoutePlannerClient } from "~/features/route-planner/client/workspace/route-planner-client";
import type { NewRoutePoint } from "~/features/route-planner/client/workspace/route-planner-model";
import {
  RouteWorkspaceProvider,
  useRouteWorkspace,
} from "~/features/route-planner/client/workspace/route-workspace-context";
import type { RoutePlan } from "~/features/route-planner/worker/contract";
import { createMockRouteGeometry } from "~/features/route-planner/worker/route-planner.mocks";
import { I18nContextProvider } from "~/integrations/i18n";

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
    key: "custom:19.95000,49.22000",
    name: "Point on map",
    detail: "49.22000° N, 19.95000° E",
    kind: "custom",
    coordinates: [19.95, 49.22],
  },
];

const route: RoutePlan = {
  id: "route-a11y",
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

const client: RoutePlannerClient = {
  list: () =>
    Promise.resolve({
      routes: [route],
      folders: [
        {
          id: "folder-alpine",
          name: "Alpine",
          createdAt: "2026-01-01T08:00:00.000Z",
          updatedAt: "2026-01-01T08:00:00.000Z",
        },
      ],
    }),
  route: (waypoints) => Promise.resolve(createMockRouteGeometry(waypoints)),
  create: () => Promise.resolve(route),
  update: () => Promise.resolve(route),
  remove: () => Promise.resolve(),
  createFolder: () =>
    Promise.resolve({
      id: "folder-new",
      name: "New",
      createdAt: "2026-01-01T08:00:00.000Z",
      updatedAt: "2026-01-01T08:00:00.000Z",
    }),
  updateFolder: () =>
    Promise.resolve({
      id: "folder-alpine",
      name: "Alpine",
      createdAt: "2026-01-01T08:00:00.000Z",
      updatedAt: "2026-01-01T08:00:00.000Z",
    }),
  removeFolder: () => Promise.resolve(),
  setFolderVisibility: () => Promise.resolve([route]),
};

const SeededPanel = () => {
  const workspace = useRouteWorkspace();

  onSettled(() => workspace.openRoute(route));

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

const Panel = (props: { children?: JSX.Element }) => (
  <I18nContextProvider>
    <RouteWorkspaceProvider client={client}>
      <MapViewProvider>
        <div class="w-[32rem] max-w-full">{props.children}</div>
      </MapViewProvider>
    </RouteWorkspaceProvider>
  </I18nContextProvider>
);

describe("Route planner panel", () => {
  it("has no WCAG violations in the empty state", async () => {
    await expectNoA11yViolations(() => (
      <Panel>
        <RoutePlannerPanel />
      </Panel>
    ));
  });

  it("has no WCAG violations with route points", async () => {
    await expectNoA11yViolations(
      () => (
        <Panel>
          <SeededPanel />
        </Panel>
      ),
      {
        ready: async () => {
          await expect.element(page.getByRole("button", { name: "Remove Giewont" })).toBeVisible();
        },
      },
    );
  });

  it("has no WCAG violations in the save dialog", async () => {
    await expectNoA11yViolations(
      () => (
        <Panel>
          <NewRoutePanel />
        </Panel>
      ),
      {
        ready: async () => {
          await page.getByRole("button", { name: "Save", exact: true }).click();
          await expect.element(page.getByRole("dialog")).toBeVisible();
          // Let the open animation settle so axe checks the final colors.
          await new Promise((resolve) => {
            setTimeout(resolve, 200);
          });
        },
      },
    );
  });
});
