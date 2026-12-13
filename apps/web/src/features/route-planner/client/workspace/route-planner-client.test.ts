import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it } from "vite-plus/test";

import type { RoutePlanPoint } from "~/features/route-planner/worker/contract";
import {
  createRoutePlannerHandlers,
  ROUTE_PLANS_ENDPOINT,
} from "~/features/route-planner/worker/route-planner.mocks";
import { createHonoClient } from "~/integrations/hono-client/create-client";
import { server } from "~/test/server";

import { createRoutePlannerClient, RoutePlannerApiError } from "./route-planner-client";

const point: RoutePlanPoint = {
  key: "place:peak:101",
  name: "Giewont",
  detail: null,
  kind: "place",
  coordinates: [19.8972, 49.2513],
};

describe("route planner client", () => {
  const client = createRoutePlannerClient(createHonoClient("http://localhost"));

  beforeEach(() => {
    server.use(...createRoutePlannerHandlers());
  });

  it("loads the seeded routes and folders", async () => {
    const library = await client.list();

    expect(library.routes.map((route) => route.name)).toContain("Alta Via 1");
    expect(library.folders.map((folder) => folder.name)).toStrictEqual(["Alpine", "Coast"]);
  });

  it("creates, updates, and deletes a route", async () => {
    const created = await client.create({
      name: "Giewont loop",
      folderId: "folder-alpine",
      points: [point],
      done: false,
      visible: true,
    });

    expect(created.id).toBe("route-1");
    expect(created.points).toStrictEqual([point]);

    const updated = await client.update(created.id, {
      name: "Giewont ridge",
      done: true,
      visible: false,
    });

    expect(updated.name).toBe("Giewont ridge");
    expect(updated.done).toBe(true);
    expect(updated.visible).toBe(false);

    await client.remove(created.id);

    const library = await client.list();
    expect(library.routes.some((route) => route.id === created.id)).toBe(false);
  });

  it("moves a route between folders and toggles a folder's visibility", async () => {
    const moved = await client.update("route-coastal-path", { folderId: "folder-coast" });

    expect(moved.folderId).toBe("folder-coast");

    const routes = await client.setFolderVisibility("folder-coast", false);

    expect(routes.every((route) => route.folderId === "folder-coast")).toBe(true);
    expect(routes.every((route) => !route.visible)).toBe(true);
  });

  it("creates, renames, and deletes folders", async () => {
    const folder = await client.createFolder({ name: "Lakes" });

    expect(folder.name).toBe("Lakes");

    const renamed = await client.updateFolder(folder.id, { name: "Lake district" });

    expect(renamed.name).toBe("Lake district");

    await client.removeFolder(folder.id);

    const library = await client.list();
    expect(library.folders.some((candidate) => candidate.id === folder.id)).toBe(false);
  });

  it("keeps a stable error code from the gateway", async () => {
    server.use(
      http.get(ROUTE_PLANS_ENDPOINT, () =>
        HttpResponse.json({ error: "route_storage_failed" }, { status: 500 }),
      ),
    );

    await expect(client.list()).rejects.toMatchObject({
      name: "RoutePlannerApiError",
      code: "route_storage_failed",
      status: 500,
    });
    await expect(client.list()).rejects.toBeInstanceOf(RoutePlannerApiError);
  });

  it("rejects a response that does not match the contract", async () => {
    server.use(http.get(ROUTE_PLANS_ENDPOINT, () => HttpResponse.json({ routes: [] })));

    await expect(client.list()).rejects.toMatchObject({
      code: "invalid_response",
    });
  });
});
