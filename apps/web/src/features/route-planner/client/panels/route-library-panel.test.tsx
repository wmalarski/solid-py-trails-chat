import type { JSX } from "@solidjs/web";
import { render } from "@solidjs/web";
import type { Map as MapLibreMap } from "maplibre-gl";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser/context";

import {
  ChatRouteSelectionProvider,
  useChatRouteSelection,
} from "~/features/chat/client/chat-route-selection";
import { MapViewProvider } from "~/features/map/client/view/map-view-context";
import type { RoutePlannerClient } from "~/features/route-planner/client/workspace/route-planner-client";
import { RouteWorkspaceProvider } from "~/features/route-planner/client/workspace/route-workspace-context";
import type { RoutePlan, UpdateRouteInput } from "~/features/route-planner/worker/contract";
import { createMockRouteGeometry } from "~/features/route-planner/worker/route-planner.mocks";
import {
  useWorkspaceTab,
  WorkspaceTabProvider,
} from "~/features/workspace/client/workspace-tab-context";
import { I18nContextProvider } from "~/integrations/i18n";

import { RouteLibraryPanel } from "./route-library-panel";

const timestamp = "2026-01-01T08:00:00.000Z";

const route: RoutePlan = {
  id: "route-alta-via-1",
  name: "Alta Via 1",
  folderId: null,
  points: [
    {
      key: "place:peak:101",
      name: "Giewont",
      detail: "Mountain peak · 1894 m",
      kind: "place",
      coordinates: [19.8972, 49.2513],
    },
    {
      key: "custom:1",
      name: "Point on map",
      detail: "49.22000° N, 19.95000° E",
      kind: "custom",
      coordinates: [19.95, 49.22],
    },
  ],
  geometry: null,
  done: false,
  visible: true,
  createdAt: timestamp,
  updatedAt: timestamp,
};

const client: RoutePlannerClient = {
  list: () => Promise.resolve({ routes: [route], folders: [] }),
  route: (waypoints) => Promise.resolve(createMockRouteGeometry(waypoints)),
  create: () => Promise.resolve(route),
  update: () => Promise.resolve(route),
  remove: () => Promise.resolve(),
  createFolder: () => Promise.reject(new Error("not used")),
  updateFolder: () => Promise.reject(new Error("not used")),
  removeFolder: () => Promise.resolve(),
  setFolderVisibility: () => Promise.resolve([route]),
};

/** Mirrors what the panels read from the contexts, without touching props. */
const ContextProbe = () => {
  const chatRoutes = useChatRouteSelection();
  const { tab } = useWorkspaceTab();

  return (
    <>
      <output data-testid="selected-routes">
        {chatRoutes
          .selected()
          .map((selected) => selected.id)
          .join(",")}
      </output>
      <output data-testid="active-tab">{tab()}</output>
    </>
  );
};

/** The library needs a live map to frame a route; a spy stands in for MapLibre. */
const fitBounds = vi.fn<(bounds: [[number, number], [number, number]]) => void>();
const map = { fitBounds } as unknown as MapLibreMap;

let cleanup: (() => void) | undefined;

const mountLibrary = (
  options: {
    initialTab?: "routes";
    initialSelected?: RoutePlan[];
    client?: RoutePlannerClient;
  } = {},
) => {
  const container = document.createElement("div");
  // oxlint-disable-next-line unicorn/prefer-dom-node-append -- HTMLRewriter merges an incompatible append() signature.
  document.body.appendChild(container);

  const dispose = render(
    (): JSX.Element => (
      <I18nContextProvider>
        <RouteWorkspaceProvider client={options.client ?? client}>
          <ChatRouteSelectionProvider initialSelected={options.initialSelected}>
            <WorkspaceTabProvider initialTab={options.initialTab}>
              <MapViewProvider initialMap={map}>
                <RouteLibraryPanel />
                <ContextProbe />
              </MapViewProvider>
            </WorkspaceTabProvider>
          </ChatRouteSelectionProvider>
        </RouteWorkspaceProvider>
      </I18nContextProvider>
    ),
    container,
  );

  cleanup = () => {
    dispose();
    container.remove();
  };
};

afterEach(() => {
  cleanup?.();
  cleanup = undefined;
  fitBounds.mockReset();
});

describe("Route library item actions", () => {
  const openRouteActions = async (name = route.name) => {
    await page.getByRole("button", { name: `More actions for ${name}` }).click();
    await expect.element(page.getByRole("menuitem", { name: "Delete" })).toBeVisible();
  };

  it("enumerates the route points with their descriptions", async () => {
    mountLibrary();

    await expect.element(page.getByText("Giewont")).toBeVisible();
    await expect.element(page.getByText("Mountain peak · 1894 m")).toBeVisible();
    await expect.element(page.getByText("Point on map")).toBeVisible();
    await expect.element(page.getByText("49.22000° N, 19.95000° E")).toBeVisible();
  });

  it("hands the saved route to the chat context and opens the chat tab", async () => {
    mountLibrary({ initialTab: "routes" });

    await openRouteActions();
    await page.getByRole("menuitem", { name: "Use in chat" }).click();

    await expect.element(page.getByTestId("selected-routes")).toHaveTextContent(route.id);
    await expect.element(page.getByTestId("active-tab")).toHaveTextContent("chat");
  });

  it("opens the saved route in the planner tab", async () => {
    mountLibrary({ initialTab: "routes" });

    await page.getByRole("button", { name: "Edit Alta Via 1" }).click();

    await expect.element(page.getByTestId("active-tab")).toHaveTextContent("planner");
    await expect.element(page.getByTestId("selected-routes")).not.toHaveTextContent(route.id);
  });

  it("hides the action once the route is in the chat context", async () => {
    mountLibrary({ initialSelected: [route] });

    await openRouteActions();

    await expect
      .element(page.getByRole("menuitem", { name: "Use in chat" }))
      .not.toBeInTheDocument();
    await expect.element(page.getByRole("button", { name: "Edit Alta Via 1" })).toBeVisible();
  });

  it("frames the route's points on the map without changing tabs", async () => {
    mountLibrary({ initialTab: "routes" });

    await page.getByRole("button", { name: "Show on map: Alta Via 1" }).click();

    expect(fitBounds).toHaveBeenCalledTimes(1);
    expect(fitBounds.mock.calls[0]?.[0]).toStrictEqual([
      [19.8972, 49.22],
      [19.95, 49.2513],
    ]);
    await expect.element(page.getByTestId("active-tab")).toHaveTextContent("routes");
  });

  it("toggles route visibility from the actions menu", async () => {
    const update = vi.fn<(routeId: string, input: UpdateRouteInput) => Promise<RoutePlan>>(
      (_routeId, input) => Promise.resolve({ ...route, ...input }),
    );
    mountLibrary({ client: { ...client, update } });

    await openRouteActions();
    await page.getByRole("menuitem", { name: "Hide" }).click();

    await vi.waitFor(() => {
      expect(update).toHaveBeenCalledWith(route.id, { visible: false });
    });
  });

  it("marks a route done from the actions menu", async () => {
    const update = vi.fn<(routeId: string, input: UpdateRouteInput) => Promise<RoutePlan>>(
      (_routeId, input) => Promise.resolve({ ...route, ...input }),
    );
    mountLibrary({ client: { ...client, update } });

    await openRouteActions();
    await page.getByRole("menuitem", { name: "Mark done" }).click();

    await vi.waitFor(() => {
      expect(update).toHaveBeenCalledWith(route.id, { done: true });
    });
  });

  it("moves a route to another folder from the actions menu", async () => {
    const folder = {
      id: "folder-alpine",
      name: "Alpine",
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const update = vi.fn<(routeId: string, input: UpdateRouteInput) => Promise<RoutePlan>>(
      (_routeId, input) => Promise.resolve({ ...route, ...input }),
    );
    mountLibrary({
      client: {
        ...client,
        list: () => Promise.resolve({ routes: [route], folders: [folder] }),
        update,
      },
    });

    await openRouteActions();
    await page.getByRole("menuitem", { name: "Change folder" }).click();
    await page.getByRole("menuitemradio", { name: "Alpine" }).click();

    await vi.waitFor(() => {
      expect(update).toHaveBeenCalledWith(route.id, { folderId: folder.id });
    });
  });

  it("waits for confirmation in an alert dialog before deleting a route", async () => {
    const remove = vi.fn<(routeId: string) => Promise<void>>(() => Promise.resolve());
    mountLibrary({ client: { ...client, remove } });

    await openRouteActions();
    await page.getByRole("menuitem", { name: "Delete" }).click();

    const dialog = page.getByRole("alertdialog");

    await expect.element(dialog).toBeVisible();
    await expect.element(page.getByRole("heading", { name: "Delete this route?" })).toBeVisible();
    await expect
      .element(dialog)
      .toHaveTextContent(
        "Delete this route?“Alta Via 1” will be permanently deleted. This cannot be undone.CancelDelete",
      );
    expect(remove).not.toHaveBeenCalled();

    await page.getByRole("button", { name: "Delete" }).click();

    await vi.waitFor(() => {
      expect(remove).toHaveBeenCalledWith(route.id);
    });
  });

  it("keeps the route when deletion is cancelled", async () => {
    const remove = vi.fn<(routeId: string) => Promise<void>>(() => Promise.resolve());
    mountLibrary({ client: { ...client, remove } });

    await openRouteActions();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    await expect.element(page.getByRole("alertdialog")).toBeVisible();

    await page.getByRole("button", { name: "Cancel" }).click();

    await expect.element(page.getByRole("alertdialog")).not.toBeInTheDocument();
    expect(remove).not.toHaveBeenCalled();
  });

  it("collapses and expands a folder from its header", async () => {
    const folder = {
      id: "folder-alpine",
      name: "Alpine",
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const folderedRoute = {
      ...route,
      id: "route-alpine",
      name: "Alpine loop",
      folderId: folder.id,
    };
    mountLibrary({
      client: {
        ...client,
        list: () => Promise.resolve({ routes: [folderedRoute], folders: [folder] }),
      },
    });

    const toggle = page.getByRole("button", { name: "Alpine 1 routes" });

    await expect.element(toggle).toHaveAttribute("aria-expanded", "true");
    await expect.element(page.getByText("Alpine loop")).toBeVisible();

    await toggle.click();

    await expect.element(toggle).toHaveAttribute("aria-expanded", "false");
    await expect.element(page.getByText("Alpine loop")).not.toBeInTheDocument();
    await expect.element(page.getByRole("button", { name: "Rename folder Alpine" })).toBeVisible();

    await toggle.click();

    await expect.element(toggle).toHaveAttribute("aria-expanded", "true");
    await expect.element(page.getByText("Alpine loop")).toBeVisible();
  });

  it("waits for confirmation in an alert dialog before deleting a folder", async () => {
    const folder = {
      id: "folder-alpine",
      name: "Alpine",
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const removeFolder = vi.fn<(folderId: string) => Promise<void>>(() => Promise.resolve());
    mountLibrary({
      client: {
        ...client,
        list: () => Promise.resolve({ routes: [], folders: [folder] }),
        removeFolder,
      },
    });

    await page.getByRole("button", { name: "Delete folder Alpine" }).click();

    const dialog = page.getByRole("alertdialog");

    await expect.element(dialog).toBeVisible();
    await expect.element(page.getByRole("heading", { name: "Delete this folder?" })).toBeVisible();
    await expect
      .element(dialog)
      .toHaveTextContent(
        "Delete this folder?“Alpine” will be permanently deleted. Its routes become ungrouped.CancelDelete",
      );
    expect(removeFolder).not.toHaveBeenCalled();

    await page.getByRole("button", { name: "Delete" }).click();

    await vi.waitFor(() => {
      expect(removeFolder).toHaveBeenCalledWith(folder.id);
    });
  });
});
