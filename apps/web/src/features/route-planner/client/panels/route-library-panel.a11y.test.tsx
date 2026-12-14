import { expectNoA11yViolations } from "@ui/test/a11y";
import { describe, expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser/context";

import { ChatRouteSelectionProvider } from "~/features/chat/client/chat-route-selection";
import { MapViewProvider } from "~/features/map/client/view/map-view-context";
import type { RoutePlannerClient } from "~/features/route-planner/client/workspace/route-planner-client";
import { RouteWorkspaceProvider } from "~/features/route-planner/client/workspace/route-workspace-context";
import type { RoutePlan } from "~/features/route-planner/worker/contract";
import { createMockRouteGeometry } from "~/features/route-planner/worker/route-planner.mocks";
import { WorkspaceTabProvider } from "~/features/workspace/client/workspace-tab-context";
import { I18nContextProvider } from "~/integrations/i18n";

import { RouteLibraryPanel } from "./route-library-panel";

const route: RoutePlan = {
  id: "route-a11y",
  name: "Giewont loop",
  folderId: "folder-alpine",
  points: [
    {
      key: "place:peak:101",
      name: "Giewont",
      detail: "Mountain peak · 1894 m",
      kind: "place",
      coordinates: [19.8972, 49.2513],
    },
  ],
  geometry: null,
  done: true,
  visible: false,
  createdAt: "2026-01-01T08:00:00.000Z",
  updatedAt: "2026-01-01T08:00:00.000Z",
};

const emptyClient: RoutePlannerClient = {
  list: () => Promise.resolve({ routes: [], folders: [] }),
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

const seededClient: RoutePlannerClient = {
  ...emptyClient,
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
};

describe("Route library panel", () => {
  it("has no WCAG violations in the empty state", async () => {
    await expectNoA11yViolations(
      () => (
        <I18nContextProvider>
          <WorkspaceTabProvider initialTab="routes">
            <RouteWorkspaceProvider client={emptyClient}>
              <ChatRouteSelectionProvider>
                <MapViewProvider>
                  <div class="w-[32rem] max-w-full">
                    <RouteLibraryPanel />
                  </div>
                </MapViewProvider>
              </ChatRouteSelectionProvider>
            </RouteWorkspaceProvider>
          </WorkspaceTabProvider>
        </I18nContextProvider>
      ),
      {
        ready: async () => {
          await expect
            .element(
              page.getByText("No saved routes yet. Plan a route and save it to see it here."),
            )
            .toBeVisible();
        },
      },
    );
  });

  it("has no WCAG violations with folders and routes", async () => {
    await expectNoA11yViolations(
      () => (
        <I18nContextProvider>
          <WorkspaceTabProvider initialTab="routes">
            <RouteWorkspaceProvider client={seededClient}>
              <ChatRouteSelectionProvider>
                <MapViewProvider>
                  <div class="w-[32rem] max-w-full">
                    <RouteLibraryPanel />
                  </div>
                </MapViewProvider>
              </ChatRouteSelectionProvider>
            </RouteWorkspaceProvider>
          </WorkspaceTabProvider>
        </I18nContextProvider>
      ),
      {
        ready: async () => {
          await expect
            .element(page.getByRole("button", { name: "Edit Giewont loop" }))
            .toBeVisible();
        },
      },
    );
  });

  it("has no WCAG violations with a folder collapsed", async () => {
    await expectNoA11yViolations(
      () => (
        <I18nContextProvider>
          <WorkspaceTabProvider initialTab="routes">
            <RouteWorkspaceProvider client={seededClient}>
              <ChatRouteSelectionProvider>
                <MapViewProvider>
                  <div class="w-[32rem] max-w-full">
                    <RouteLibraryPanel />
                  </div>
                </MapViewProvider>
              </ChatRouteSelectionProvider>
            </RouteWorkspaceProvider>
          </WorkspaceTabProvider>
        </I18nContextProvider>
      ),
      {
        ready: async () => {
          await page.getByRole("button", { name: "Alpine 1 routes" }).click();
          await expect
            .element(page.getByRole("button", { name: "Alpine 1 routes" }))
            .toHaveAttribute("aria-expanded", "false");
        },
      },
    );
  });

  it("has no WCAG violations with the route actions menu open", async () => {
    await expectNoA11yViolations(
      () => (
        <I18nContextProvider>
          <WorkspaceTabProvider initialTab="routes">
            <RouteWorkspaceProvider client={seededClient}>
              <ChatRouteSelectionProvider>
                <MapViewProvider>
                  <div class="w-[32rem] max-w-full">
                    <RouteLibraryPanel />
                  </div>
                </MapViewProvider>
              </ChatRouteSelectionProvider>
            </RouteWorkspaceProvider>
          </WorkspaceTabProvider>
        </I18nContextProvider>
      ),
      {
        ready: async () => {
          await page.getByRole("button", { name: "More actions for Giewont loop" }).click();
          await expect.element(page.getByRole("menuitem", { name: "Show" })).toBeVisible();
          // Let the open animation settle so axe measures the final opacity.
          await new Promise((resolve) => {
            setTimeout(resolve, 200);
          });
        },
      },
    );
  });

  it("has no WCAG violations in the delete-route alert dialog", async () => {
    await expectNoA11yViolations(
      () => (
        <I18nContextProvider>
          <WorkspaceTabProvider initialTab="routes">
            <RouteWorkspaceProvider client={seededClient}>
              <ChatRouteSelectionProvider>
                <MapViewProvider>
                  <div class="w-[32rem] max-w-full">
                    <RouteLibraryPanel />
                  </div>
                </MapViewProvider>
              </ChatRouteSelectionProvider>
            </RouteWorkspaceProvider>
          </WorkspaceTabProvider>
        </I18nContextProvider>
      ),
      {
        ready: async () => {
          await page.getByRole("button", { name: "More actions for Giewont loop" }).click();
          await page.getByRole("menuitem", { name: "Delete" }).click();
          await expect.element(page.getByRole("alertdialog")).toBeVisible();
          // Let the open animation settle so axe measures the final target box.
          await new Promise((resolve) => {
            setTimeout(resolve, 200);
          });
        },
      },
    );
  });
});
