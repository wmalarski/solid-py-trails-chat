import type { JSX } from "@solidjs/web";
import { render } from "@solidjs/web";
import type { Map as MapLibreMap } from "maplibre-gl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser/context";

import { MapViewProvider } from "~/features/map/client/view/map-view-context";
import type { RoutePlannerClient } from "~/features/route-planner/client/workspace/route-planner-client";
import { RouteWorkspaceProvider } from "~/features/route-planner/client/workspace/route-workspace-context";
import type { RoutePlan } from "~/features/route-planner/worker/contract";
import { createMockRouteGeometry } from "~/features/route-planner/worker/route-planner.mocks";
import {
  useWorkspaceTab,
  WorkspaceTabProvider,
} from "~/features/workspace/client/workspace-tab-context";
import { HonoClientContextProvider } from "~/integrations/hono-client/hono-client-context";
import { I18nContextProvider } from "~/integrations/i18n";

import type { streamChatEvents as StreamChatEvents } from "./chat-client";
import { ChatRouteSelectionProvider } from "./chat-route-selection";
import { ChatView } from "./chat-view";

const { streamChatEvents } = vi.hoisted(() => ({
  streamChatEvents: vi.fn<typeof StreamChatEvents>(),
}));

vi.mock("./chat-client", () => ({ streamChatEvents }));

const route: RoutePlan = {
  id: "route-alta-via-1",
  name: "Alta Via 1",
  folderId: null,
  points: [
    {
      key: "place:peak:101",
      name: "Giewont",
      detail: null,
      kind: "place",
      coordinates: [19.8972, 49.2513],
    },
  ],
  geometry: null,
  done: false,
  visible: true,
  createdAt: "2026-01-01T08:00:00.000Z",
  updatedAt: "2026-01-01T08:00:00.000Z",
};

const folderRoute: RoutePlan = {
  ...route,
  id: "route-tour-du-mont-blanc",
  name: "Tour du Mont Blanc",
  folderId: "folder-alps",
};

const alpsFolder = {
  id: "folder-alps",
  name: "Alps",
  createdAt: "2026-01-01T08:00:00.000Z",
  updatedAt: "2026-01-01T08:00:00.000Z",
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

const groupedClient: RoutePlannerClient = {
  ...client,
  list: () => Promise.resolve({ routes: [route, folderRoute], folders: [alpsFolder] }),
};

/** Reads the tab a route action switched to, without going through ChatView props. */
const TabProbe = () => {
  const { tab } = useWorkspaceTab();

  return <output data-testid="active-tab">{tab()}</output>;
};

/** The chat needs a live map to frame a route; a spy stands in for MapLibre. */
const fitBounds = vi.fn<(bounds: [[number, number], [number, number]]) => void>();
const map = { fitBounds } as unknown as MapLibreMap;

const chatView = (plannerClient: RoutePlannerClient) => () => (
  <I18nContextProvider>
    <HonoClientContextProvider>
      <RouteWorkspaceProvider client={plannerClient}>
        <ChatRouteSelectionProvider>
          <MapViewProvider initialMap={map}>
            <WorkspaceTabProvider>
              <ChatView />
              <TabProbe />
            </WorkspaceTabProvider>
          </MapViewProvider>
        </ChatRouteSelectionProvider>
      </RouteWorkspaceProvider>
    </HonoClientContextProvider>
  </I18nContextProvider>
);

let cleanup: (() => void) | undefined;

const mountChatView = (view: () => JSX.Element) => {
  const container = document.createElement("div");
  // oxlint-disable-next-line unicorn/prefer-dom-node-append -- HTMLRewriter merges an incompatible append() signature.
  document.body.appendChild(container);

  const dispose = render(view, container);

  cleanup = () => {
    dispose();
    container.remove();
  };
};

beforeEach(() => {
  streamChatEvents.mockReset();
  streamChatEvents.mockImplementation(async function* () {
    await Promise.resolve();
    yield { type: "delta", text: "Try the lower loop." };
    yield { type: "done" };
  });
});

afterEach(() => {
  cleanup?.();
  cleanup = undefined;
  fitBounds.mockReset();
});

describe("ChatView route context", () => {
  it("sends the selected routes beside the question", async () => {
    mountChatView(chatView(client));

    await expect.element(page.getByRole("combobox", { name: "Route context" })).toBeVisible();

    await page.getByRole("combobox", { name: "Route context" }).click();
    await page.getByRole("option", { name: "Alta Via 1" }).click();

    await expect.element(page.getByRole("button", { name: "Remove Alta Via 1" })).toBeVisible();
    await expect.element(page.getByText("Giewont")).toBeVisible();
    await expect.element(page.getByText("Place · 49.25130° N, 19.89720° E")).toBeVisible();

    await page.getByLabelText("Message").fill("When should I hike the Alta Via 1?");
    await page.getByRole("button", { name: "Send" }).click();

    await expect.element(page.getByText("Try the lower loop.")).toBeVisible();

    expect(streamChatEvents).toHaveBeenCalledWith(
      expect.anything(),
      {
        messages: [{ role: "user", content: "When should I hike the Alta Via 1?" }],
        routes: [
          {
            id: "route-alta-via-1",
            name: "Alta Via 1",
            done: false,
            points: [
              {
                name: "Giewont",
                detail: null,
                kind: "place",
                coordinates: [19.8972, 49.2513],
              },
            ],
          },
        ],
      },
      expect.any(AbortSignal),
    );
  });

  it("frames a selected route on the map", async () => {
    mountChatView(chatView(client));

    await page.getByRole("combobox", { name: "Route context" }).click();
    await page.getByRole("option", { name: "Alta Via 1" }).click();
    await userEvent.keyboard("{Escape}");
    await page.getByRole("button", { name: "Show on map: Alta Via 1" }).click();

    expect(fitBounds).toHaveBeenCalledTimes(1);
    expect(fitBounds.mock.calls[0]?.[0]).toStrictEqual([
      [19.8972, 49.2513],
      [19.8972, 49.2513],
    ]);
  });

  it("groups saved routes by folder", async () => {
    mountChatView(chatView(groupedClient));

    await page.getByRole("combobox", { name: "Route context" }).click();

    await expect.element(page.getByText("Alps")).toBeVisible();
    await expect.element(page.getByText("Ungrouped")).toBeVisible();
    await expect.element(page.getByRole("option", { name: "Tour du Mont Blanc" })).toBeVisible();
    await expect.element(page.getByRole("option", { name: "Alta Via 1" })).toBeVisible();
  });

  it("opens a selected route in the planner tab", async () => {
    mountChatView(chatView(client));

    await page.getByRole("combobox", { name: "Route context" }).click();
    await page.getByRole("option", { name: "Alta Via 1" }).click();
    await userEvent.keyboard("{Escape}");
    await page.getByRole("button", { name: "Edit Alta Via 1" }).click();

    await expect.element(page.getByTestId("active-tab")).toHaveTextContent("planner");
  });

  it("hides the route picker and keeps the conversation visible when collapsed", async () => {
    mountChatView(chatView(client));

    const toggle = page.getByRole("button", { name: "Route context" });
    const combobox = page.getByRole("combobox", { name: "Route context" });

    await expect.element(toggle).toHaveAttribute("aria-expanded", "true");
    await expect.element(combobox).toBeVisible();

    await page.getByRole("combobox", { name: "Route context" }).click();
    await page.getByRole("option", { name: "Alta Via 1" }).click();

    await expect.element(page.getByText("1 selected")).toBeVisible();

    await toggle.click();

    await expect.element(toggle).toHaveAttribute("aria-expanded", "false");
    await expect.element(combobox).not.toBeInTheDocument();
    await expect.element(page.getByText("Selected routes")).not.toBeInTheDocument();
    await expect
      .element(page.getByText("No messages yet. Ask about a trail to get started."))
      .toBeVisible();
  });
});
