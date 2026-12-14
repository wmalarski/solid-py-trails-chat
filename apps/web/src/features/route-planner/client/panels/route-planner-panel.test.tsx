import type { JSX } from "@solidjs/web";
import { render } from "@solidjs/web";
import type { Map as MapLibreMap } from "maplibre-gl";
import { onSettled } from "solid-js";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser/context";

import { MapViewProvider } from "~/features/map/client/view/map-view-context";
import type { RoutePlannerClient } from "~/features/route-planner/client/workspace/route-planner-client";
import type { NewRoutePoint } from "~/features/route-planner/client/workspace/route-planner-model";
import {
  RouteWorkspaceProvider,
  useRouteWorkspace,
} from "~/features/route-planner/client/workspace/route-workspace-context";
import type {
  CreateRouteInput,
  RoutePlan,
  UpdateRouteInput,
} from "~/features/route-planner/worker/contract";
import { createMockRouteGeometry } from "~/features/route-planner/worker/route-planner.mocks";
import { I18nContextProvider } from "~/integrations/i18n";

import { RoutePlannerPanel } from "./route-planner-panel";

const timestamp = "2026-01-01T08:00:00.000Z";
const pointOnMapText = /Point on map/u;
const ELEVATION_PROFILE = /Elevation profile/u;
const ROUTE_TERRAIN = /Route terrain:/u;
const ROUTING_UNAVAILABLE = /Trail routing is unavailable/u;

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

const savedRoute: RoutePlan = {
  id: "route-saved",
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
  createdAt: timestamp,
  updatedAt: timestamp,
};

const folder = {
  id: "folder-alpine",
  name: "Alpine",
  createdAt: timestamp,
  updatedAt: timestamp,
};

const createClient = (created: CreateRouteInput[]): RoutePlannerClient => ({
  list: () => Promise.resolve({ routes: [savedRoute], folders: [folder] }),
  route: (waypoints) => Promise.resolve(createMockRouteGeometry(waypoints)),
  create: (input) => {
    created.push(input);
    return Promise.resolve({
      id: "route-new",
      name: input.name,
      folderId: input.folderId,
      points: input.points,
      geometry: input.geometry,
      done: input.done,
      visible: input.visible,
      createdAt: timestamp,
      updatedAt: timestamp,
    });
  },
  update: (routeId: string, input: UpdateRouteInput) =>
    Promise.resolve({
      ...savedRoute,
      ...input,
      id: routeId,
      points: input.points ?? savedRoute.points,
      folderId: input.folderId ?? savedRoute.folderId,
    }),
  remove: () => Promise.resolve(),
  createFolder: () => Promise.resolve(folder),
  updateFolder: () => Promise.resolve(folder),
  removeFolder: () => Promise.resolve(),
  setFolderVisibility: () => Promise.resolve([savedRoute]),
});

const NewRoutePanel = () => {
  const workspace = useRouteWorkspace();

  onSettled(() => {
    for (const point of points) {
      workspace.addPoint(point);
    }
  });

  return <RoutePlannerPanel />;
};

const PrependedRoutePanel = () => {
  const workspace = useRouteWorkspace();

  onSettled(() => {
    const first = points[0];
    const second = points[1];

    if (first && second) {
      workspace.addPoint(first);
      workspace.addPoint(second, "start");
    }
  });

  return (
    <>
      <RoutePlannerPanel />
      <OrderProbe />
    </>
  );
};

const SavedRoutePanel = () => {
  const workspace = useRouteWorkspace();

  onSettled(() => workspace.openRoute(savedRoute));

  return <RoutePlannerPanel />;
};

const OrderProbe = () => {
  const workspace = useRouteWorkspace();

  return (
    <output data-testid="order">
      {workspace.draft.points.map((point) => point.name).join("|")}
    </output>
  );
};

const ProfileHoverProbe = () => {
  const workspace = useRouteWorkspace();

  return <output data-testid="profile-hover">{workspace.profileHover()?.toFixed(0) ?? ""}</output>;
};

/** The planner needs a live map to frame a route; a spy stands in for MapLibre. */
const fitBounds = vi.fn<(bounds: [[number, number], [number, number]]) => void>();
const map = { fitBounds } as unknown as MapLibreMap;

let cleanup: (() => void) | undefined;

afterEach(() => {
  cleanup?.();
  cleanup = undefined;
  fitBounds.mockReset();
});

const mountPanel = (panel: () => JSX.Element, client: RoutePlannerClient) => {
  const container = document.createElement("div");
  // oxlint-disable-next-line unicorn/prefer-dom-node-append -- HTMLRewriter merges an incompatible append() signature.
  document.body.appendChild(container);

  const dispose = render(
    () => (
      <I18nContextProvider>
        <RouteWorkspaceProvider client={client}>
          <MapViewProvider initialMap={map}>{panel()}</MapViewProvider>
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

describe("Route planner save flow", () => {
  it("collects the name and folder in a dialog when saving a new route", async () => {
    const created: CreateRouteInput[] = [];
    mountPanel(() => <NewRoutePanel />, createClient(created));

    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect.element(page.getByRole("dialog")).toBeVisible();
    await page.getByLabelText("Route name").fill("Giewont loop");
    await page.getByRole("button", { name: "Save route" }).click();

    await expect.poll(() => created.length).toBe(1);
    expect(created[0]).toMatchObject({
      name: "Giewont loop",
      folderId: null,
      done: false,
      visible: true,
    });
    expect(created[0]?.points.map((point) => point.key)).toStrictEqual(
      points.map((point) => point.key),
    );
    await expect.element(page.getByText("Giewont loop", { exact: true })).toBeVisible();
  });

  it("prefills the dialog with the saved route when saving as new", async () => {
    const created: CreateRouteInput[] = [];
    mountPanel(() => <SavedRoutePanel />, createClient(created));

    await expect.element(page.getByText("Giewont loop", { exact: true })).toBeVisible();
    await expect.element(page.getByText("Alpine", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Save as new" }).click();
    await expect.element(page.getByRole("dialog")).toBeVisible();
    await expect.element(page.getByLabelText("Route name")).toHaveValue("Giewont loop");
    await expect
      .element(page.getByRole("combobox", { name: "Folder" }))
      .toHaveTextContent("Alpine");

    await page.getByLabelText("Route name").fill("Giewont loop copy");
    await page.getByRole("button", { name: "Save route" }).click();

    await expect.poll(() => created.length).toBe(1);
    expect(created[0]).toMatchObject({
      name: "Giewont loop copy",
      folderId: "folder-alpine",
      done: false,
      visible: true,
    });
  });

  it("adds a point to the start of the route", async () => {
    const created: CreateRouteInput[] = [];
    mountPanel(() => <PrependedRoutePanel />, createClient(created));

    await expect.element(page.getByTestId("order")).toHaveTextContent("Point on map|Giewont");
  });

  it("reorders the route points by keyboard from the sortable handle", async () => {
    const created: CreateRouteInput[] = [];
    mountPanel(
      () => (
        <>
          <SavedRoutePanel />
          <OrderProbe />
        </>
      ),
      createClient(created),
    );

    await expect.element(page.getByRole("button", { name: "Reorder Point on map" })).toBeVisible();
    await page.getByRole("button", { name: "Reorder Point on map" }).click();
    await userEvent.keyboard(" ");
    await userEvent.keyboard("{ArrowUp}");
    await userEvent.keyboard(" ");

    await expect.element(page.getByTestId("order")).toHaveTextContent("Point on map|Giewont");
    await expect.element(page.getByRole("listitem").first()).toMatchTextContent(pointOnMapText);
  });

  it("shows the routed distance, elevation gain, and profile", async () => {
    const created: CreateRouteInput[] = [];
    mountPanel(() => <NewRoutePanel />, createClient(created));

    await expect.element(page.getByText("Distance", { exact: true })).toBeVisible();
    await expect.element(page.getByText("Ascent", { exact: true })).toBeVisible();
    await expect.element(page.getByText("Descent", { exact: true })).toBeVisible();
    await expect.element(page.getByRole("img", { name: ELEVATION_PROFILE })).toBeVisible();
  });

  it("shows the terrain breakdown and a type tooltip on hover", async () => {
    const created: CreateRouteInput[] = [];
    mountPanel(() => <NewRoutePanel />, createClient(created));

    const chart = page.getByRole("img", { name: ELEVATION_PROFILE });
    const terrain = page.getByRole("img", { name: ROUTE_TERRAIN });

    await expect.element(chart).toBeVisible();
    await expect.element(terrain).toBeVisible();
    expect(terrain.element().getBoundingClientRect().width).toBeCloseTo(
      chart.element().getBoundingClientRect().width,
      0,
    );
    await expect.element(page.getByText("Asphalt", { exact: true })).toBeVisible();
    await expect.element(page.getByText("Paved", { exact: true })).toBeVisible();
    await expect.element(page.getByText("Natural terrain", { exact: true })).toBeVisible();
    await expect.element(page.getByText("25%", { exact: true })).toBeVisible();

    await terrain.hover();
    await expect.element(page.getByRole("tooltip")).toHaveTextContent("Paved");

    await terrain.unhover();
    await expect.element(page.getByRole("tooltip")).not.toBeInTheDocument();
  });

  it("marks the hovered elevation point with a guide and clears it on leave", async () => {
    const created: CreateRouteInput[] = [];
    mountPanel(
      () => (
        <>
          <NewRoutePanel />
          <ProfileHoverProbe />
        </>
      ),
      createClient(created),
    );

    const chart = page.getByRole("img", { name: ELEVATION_PROFILE });
    const probe = page.getByTestId("profile-hover");
    await expect.element(chart).toBeVisible();

    await chart.hover();
    await expect
      .poll(() => chart.element().querySelector("line[data-elevation-hover]"))
      .not.toBeNull();
    await expect.poll(() => probe.element().textContent).not.toBe("");
    await expect.element(page.getByText("Distance from start")).toBeVisible();
    await expect.element(page.getByText("Altitude")).toBeVisible();

    await chart.unhover();
    await expect.poll(() => chart.element().querySelector("line[data-elevation-hover]")).toBeNull();
    await expect.poll(() => probe.element().textContent).toBe("");
    await expect.element(page.getByText("Distance from start")).not.toBeInTheDocument();
    await expect.element(page.getByText("Altitude")).not.toBeInTheDocument();
  });

  it("retries trail routing after a failure", async () => {
    const base = createClient([]);
    const route = vi.fn<RoutePlannerClient["route"]>(base.route);
    route.mockRejectedValueOnce(new Error("Router offline"));
    const client: RoutePlannerClient = { ...base, route };

    mountPanel(() => <NewRoutePanel />, client);

    await expect.element(page.getByText(ROUTING_UNAVAILABLE)).toBeVisible();
    await page.getByRole("button", { name: "Retry" }).click();

    await expect.element(page.getByText("Distance", { exact: true })).toBeVisible();
    expect(route).toHaveBeenCalledTimes(2);
  });

  it("resets the planner back to an empty draft", async () => {
    const created: CreateRouteInput[] = [];
    mountPanel(
      () => (
        <>
          <SavedRoutePanel />
          <OrderProbe />
        </>
      ),
      createClient(created),
    );

    await expect.element(page.getByText("Giewont loop", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Reset", exact: true }).click();

    await expect.element(page.getByTestId("order")).toHaveTextContent("");
    await expect.element(page.getByText("Route planner", { exact: true })).toBeVisible();
    await expect.element(page.getByText("No route points yet", { exact: false })).toBeVisible();
    await expect.element(page.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
  });

  it("frames the drafted route on the map", async () => {
    const created: CreateRouteInput[] = [];
    mountPanel(() => <SavedRoutePanel />, createClient(created));

    await expect.element(page.getByText("Giewont loop", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Show on map: Giewont loop" }).click();

    expect(fitBounds).toHaveBeenCalledTimes(1);
    expect(fitBounds.mock.calls[0]?.[0]).toStrictEqual([
      [19.8972, 49.22],
      [19.95, 49.2513],
    ]);
  });
});
