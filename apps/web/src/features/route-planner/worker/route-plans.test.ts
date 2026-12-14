import { HttpResponse } from "msw";
import { http } from "msw/http";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";

import type { TestDatabase } from "~/test/d1";
import { createTestDatabase } from "~/test/d1";
import { createTestEnv } from "~/test/env";
import { server } from "~/test/server";
import app from "~/worker";

import type { RouteGeometry, RoutePlanPoint } from "./contract";
import {
  MAX_FOLDER_NAME_LENGTH,
  MAX_FOLDERS,
  MAX_ROUTE_NAME_LENGTH,
  MAX_ROUTE_POINTS,
  MAX_ROUTE_REQUEST_BYTES,
  MAX_ROUTES,
  parseRouteFolderResponse,
  parseRoutePlanResponse,
  parseRoutePlansResponse,
  parseRoutePreviewResponse,
  parseRoutesResponse,
} from "./contract";

const FOLDER_CREATED_AT = "2026-01-01T08:00:00.000Z";

const createPoint = (
  key: string,
  coordinates: [number, number] = [19.9, 49.2],
): RoutePlanPoint => ({
  key,
  name: `Point ${key}`,
  detail: null,
  kind: "place",
  coordinates,
});

const routePoints: RoutePlanPoint[] = [createPoint("peak-a"), createPoint("peak-b", [20, 49.3])];

const routeGeometry: RouteGeometry = {
  coordinates: [
    [19.9, 49.2, 900],
    [19.95, 49.25, 1200],
    [20, 49.3, 1100],
  ],
  distanceMeters: 12_400,
  ascentMeters: 640,
  descentMeters: 440,
  surfaces: [
    { type: "asphalt", startMeters: 0, endMeters: 3000 },
    { type: "paved", startMeters: 3000, endMeters: 5500 },
    { type: "natural", startMeters: 5500, endMeters: 12_400 },
  ],
};

describe("/api/route-plans", () => {
  let database: TestDatabase;
  let dispose: () => Promise<void> = async () => {};

  beforeEach(async () => {
    ({ database, dispose } = await createTestDatabase());
  });

  afterEach(async () => {
    await dispose();
  });

  const request = (path: string, init?: RequestInit) =>
    app.request(path, init, createTestEnv({ prod_d1_trails: database }));

  const sendJson = (path: string, method: string, body: unknown) =>
    request(path, {
      method,
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });

  const insertFolder = (id: string, name: string) =>
    database
      .prepare("INSERT INTO route_folders (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)")
      .bind(id, name, FOLDER_CREATED_AT, FOLDER_CREATED_AT);

  const insertRoute = ({
    id,
    name,
    folderId = null,
    points = [],
    geometry = null,
    done = false,
    visible = true,
    createdAt = FOLDER_CREATED_AT,
  }: {
    id: string;
    name: string;
    folderId?: string | null;
    points?: RoutePlanPoint[];
    geometry?: RouteGeometry | null;
    done?: boolean;
    visible?: boolean;
    createdAt?: string;
  }) =>
    database
      .prepare(
        "INSERT INTO route_plans (id, name, folder_id, points, geometry, done, visible, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
      )
      .bind(
        id,
        name,
        folderId,
        JSON.stringify(points),
        geometry === null ? null : JSON.stringify(geometry),
        done ? 1 : 0,
        visible ? 1 : 0,
        createdAt,
        createdAt,
      );

  const readRoutes = async () => {
    const response = await request("/api/route-plans");
    const payload = parseRoutePlansResponse(await response.json());

    expect(response.status).toBe(200);
    expect(payload).not.toBeNull();

    return payload as NonNullable<typeof payload>;
  };

  describe("GET /", () => {
    it("returns both tables, newest route first, with structured points", async () => {
      await database.batch([
        insertFolder("folder-tatry", "Tatry"),
        insertFolder("folder-alps", "alps"),
        insertRoute({
          id: "route-older",
          name: "Older loop",
          folderId: "folder-alps",
          points: routePoints,
          createdAt: "2026-01-03T08:00:00.000Z",
        }),
        insertRoute({
          id: "route-newer",
          name: "Newer traverse",
          points: [createPoint("summit")],
          done: true,
          visible: false,
          createdAt: "2026-02-01T08:00:00.000Z",
        }),
      ]);

      const response = await request("/api/route-plans");

      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(parseRoutePlansResponse(await response.json())).toStrictEqual({
        folders: [
          {
            id: "folder-alps",
            name: "alps",
            createdAt: FOLDER_CREATED_AT,
            updatedAt: FOLDER_CREATED_AT,
          },
          {
            id: "folder-tatry",
            name: "Tatry",
            createdAt: FOLDER_CREATED_AT,
            updatedAt: FOLDER_CREATED_AT,
          },
        ],
        routes: [
          {
            id: "route-newer",
            name: "Newer traverse",
            folderId: null,
            points: [createPoint("summit")],
            geometry: null,
            done: true,
            visible: false,
            createdAt: "2026-02-01T08:00:00.000Z",
            updatedAt: "2026-02-01T08:00:00.000Z",
          },
          {
            id: "route-older",
            name: "Older loop",
            folderId: "folder-alps",
            points: routePoints,
            geometry: null,
            done: false,
            visible: true,
            createdAt: "2026-01-03T08:00:00.000Z",
            updatedAt: "2026-01-03T08:00:00.000Z",
          },
        ],
      });
    });

    it("returns empty lists before anything is saved", async () => {
      await expect(readRoutes()).resolves.toStrictEqual({ folders: [], routes: [] });
    });

    it("returns a stored routed line and ignores a corrupt one", async () => {
      await database.batch([
        insertRoute({ id: "route-routed", name: "Routed", geometry: routeGeometry }),
        insertRoute({ id: "route-corrupt-line", name: "Corrupt line" }),
      ]);
      await database
        .prepare("UPDATE route_plans SET geometry = ? WHERE id = ?")
        .bind("not-json", "route-corrupt-line")
        .run();

      const routes = (await readRoutes()).routes;

      expect(routes.find((route) => route.id === "route-routed")?.geometry).toStrictEqual(
        routeGeometry,
      );
      expect(routes.find((route) => route.id === "route-corrupt-line")?.geometry).toBeNull();
    });

    it("returns route_storage_failed for a row with corrupt points", async () => {
      await database
        .prepare(
          "INSERT INTO route_plans (id, name, folder_id, points, done, visible, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(
          "route-corrupt",
          "Corrupt",
          null,
          "not-json",
          0,
          1,
          FOLDER_CREATED_AT,
          FOLDER_CREATED_AT,
        )
        .run();

      const response = await request("/api/route-plans");

      expect(response.status).toBe(500);
      await expect(response.json()).resolves.toStrictEqual({ error: "route_storage_failed" });
    });
  });

  describe("POST /preview", () => {
    const ROUTING_API = "https://router.test/brouter";

    const preview = (body: unknown) =>
      app.request(
        "/api/route-plans/preview",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        },
        createTestEnv({ ROUTING_API_URL: ROUTING_API, ROUTING_PROFILE: "hiking-mountain" }),
      );

    const brouterHandler = (coordinates: unknown[][], properties: Record<string, string> = {}) =>
      http.get(ROUTING_API, () =>
        HttpResponse.json({
          type: "FeatureCollection",
          features: [
            {
              type: "Feature",
              properties: {
                "track-length": "1200",
                "filtered ascend": "300",
                ...properties,
              },
              geometry: { type: "LineString", coordinates },
            },
          ],
        }),
      );

    it("routes through the configured service and keeps the elevation totals", async () => {
      server.use(
        brouterHandler([
          [19.9, 49.2, 900],
          [19.95, 49.35, 1200],
          [20, 49.3, 1100],
        ]),
      );

      const response = await preview({
        waypoints: [
          [19.9, 49.2],
          [20, 49.3],
        ],
      });

      expect(response.status).toBe(200);

      const payload = parseRoutePreviewResponse(await response.json());

      expect(payload?.route).toMatchObject({
        distanceMeters: 1200,
        ascentMeters: 300,
        descentMeters: 100,
      });
      expect(payload?.route.coordinates).toHaveLength(3);
    });

    it("rejects a preview with fewer than two waypoints before calling the router", async () => {
      const response = await preview({ waypoints: [[19.9, 49.2]] });

      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toStrictEqual({ error: "invalid_route_preview" });
    });

    it("reports an upstream failure as routing_unavailable", async () => {
      server.use(
        http.get(
          ROUTING_API,
          () => new HttpResponse("datafile E0_N0.rd5 not found", { status: 400 }),
        ),
      );

      const response = await preview({
        waypoints: [
          [0, 0],
          [1, 1],
        ],
      });

      expect(response.status).toBe(502);
      await expect(response.json()).resolves.toMatchObject({ error: "routing_unavailable" });
    });

    it("reports a router answer without a usable line as routing_unavailable", async () => {
      server.use(brouterHandler([[19.9, 49.2, 900]]));

      const response = await preview({
        waypoints: [
          [19.9, 49.2],
          [20, 49.3],
        ],
      });

      expect(response.status).toBe(502);
      await expect(response.json()).resolves.toMatchObject({ error: "routing_unavailable" });
    });

    it("rejects a cross-site browser request", async () => {
      const response = await app.request(
        "/api/route-plans/preview",
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin: "https://evil.example",
          },
          body: JSON.stringify({
            waypoints: [
              [19.9, 49.2],
              [20, 49.3],
            ],
          }),
        },
        createTestEnv(),
      );

      expect(response.status).toBe(403);
      await expect(response.json()).resolves.toStrictEqual({ error: "cross_site_request" });
    });
  });

  describe("POST /", () => {
    it("creates a route with defaults and a trimmed name", async () => {
      await insertFolder("folder-alps", "Alps").run();

      const response = await sendJson("/api/route-plans", "POST", {
        name: "  High traverse  ",
        folderId: "folder-alps",
        points: routePoints,
        geometry: routeGeometry,
      });

      expect(response.status).toBe(201);
      expect(response.headers.get("cache-control")).toBe("no-store");

      const payload = parseRoutePlanResponse(await response.json());

      expect(payload).not.toBeNull();
      expect(payload?.route).toMatchObject({
        name: "High traverse",
        folderId: "folder-alps",
        points: routePoints,
        geometry: routeGeometry,
        done: false,
        visible: true,
      });
      expect(payload?.route.id).toStrictEqual(expect.any(String));
      expect(payload?.route.createdAt).toStrictEqual(payload?.route.updatedAt);

      await expect(readRoutes()).resolves.toMatchObject({
        routes: [{ id: payload?.route.id, name: "High traverse" }],
      });
    });

    it("rejects an invalid name", async () => {
      const response = await sendJson("/api/route-plans", "POST", {
        name: "x".repeat(MAX_ROUTE_NAME_LENGTH + 1),
        points: [],
      });

      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toStrictEqual({ error: "invalid_route" });
    });

    it("rejects duplicate point keys", async () => {
      const response = await sendJson("/api/route-plans", "POST", {
        name: "Duplicate",
        points: [createPoint("same"), createPoint("same")],
      });

      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toStrictEqual({ error: "invalid_route" });
    });

    it("rejects more points than the route limit", async () => {
      const response = await sendJson("/api/route-plans", "POST", {
        name: "Too long",
        points: Array.from({ length: MAX_ROUTE_POINTS + 1 }, (_, index) =>
          createPoint(`point-${index}`),
        ),
      });

      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toStrictEqual({ error: "invalid_route" });
    });

    it("rejects coordinates outside the map bounds", async () => {
      const response = await sendJson("/api/route-plans", "POST", {
        name: "Off the map",
        points: [createPoint("bad", [181, 49.2])],
      });

      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toStrictEqual({ error: "invalid_route" });
    });

    it("rejects an unknown folder", async () => {
      const response = await sendJson("/api/route-plans", "POST", {
        name: "Orphan",
        folderId: "folder-missing",
        points: [],
      });

      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toStrictEqual({ error: "unknown_folder" });
    });

    it("rejects an invalid terrain section in a routed line", async () => {
      const response = await sendJson("/api/route-plans", "POST", {
        name: "Bad terrain",
        points: [],
        geometry: {
          ...routeGeometry,
          surfaces: [{ type: "asphalt", startMeters: 500, endMeters: 500 }],
        },
      });

      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toStrictEqual({ error: "invalid_route" });
    });

    it("rejects the request once the route limit is reached", async () => {
      await database.batch(
        Array.from({ length: MAX_ROUTES }, (_, index) =>
          insertRoute({ id: `route-${index}`, name: `Route ${index}` }),
        ),
      );

      const response = await sendJson("/api/route-plans", "POST", {
        name: "One too many",
        points: [],
      });

      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toStrictEqual({ error: "invalid_route" });
    });

    it("rejects a cross-site browser request", async () => {
      const response = await request("/api/route-plans", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "https://evil.example",
        },
        body: JSON.stringify({ name: "Forged", points: [] }),
      });

      expect(response.status).toBe(403);
      await expect(response.json()).resolves.toStrictEqual({ error: "cross_site_request" });
    });

    it("rejects a non-JSON content type", async () => {
      const response = await request("/api/route-plans", {
        method: "POST",
        headers: { "content-type": "application/xml" },
        body: "<route />",
      });

      expect(response.status).toBe(415);
      await expect(response.json()).resolves.toStrictEqual({ error: "unsupported_media_type" });
    });

    it("rejects a body over the route request limit before parsing it", async () => {
      const response = await request("/api/route-plans", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "x".repeat(MAX_ROUTE_REQUEST_BYTES + 1),
      });

      expect(response.status).toBe(413);
      await expect(response.json()).resolves.toStrictEqual({ error: "route_request_too_large" });
    });
  });

  describe("PATCH /:routeId", () => {
    it("applies a partial update", async () => {
      await insertRoute({ id: "route-1", name: "Old name" }).run();

      const response = await sendJson("/api/route-plans/route-1", "PATCH", {
        name: "New name",
        points: routePoints,
        done: true,
        visible: false,
      });

      expect(response.status).toBe(200);

      const payload = parseRoutePlanResponse(await response.json());

      expect(payload?.route).toMatchObject({
        id: "route-1",
        name: "New name",
        folderId: null,
        points: routePoints,
        done: true,
        visible: false,
      });
    });

    it("stores a routed line with the points update", async () => {
      await insertRoute({ id: "route-1", name: "Route" }).run();

      const response = await sendJson("/api/route-plans/route-1", "PATCH", {
        points: routePoints,
        geometry: routeGeometry,
      });

      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toMatchObject({
        route: { points: routePoints, geometry: routeGeometry },
      });

      const stored = await request("/api/route-plans");
      const payload = parseRoutePlansResponse(await stored.json());

      expect(payload?.routes[0]?.geometry).toStrictEqual(routeGeometry);
    });

    it("clears a routed line when geometry is set to null", async () => {
      await insertRoute({
        id: "route-1",
        name: "Route",
        points: routePoints,
        geometry: routeGeometry,
      }).run();

      const response = await sendJson("/api/route-plans/route-1", "PATCH", { geometry: null });

      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toMatchObject({ route: { geometry: null } });
    });

    it("moves a route into a folder and back out", async () => {
      await database.batch([
        insertFolder("folder-alps", "Alps"),
        insertRoute({ id: "route-1", name: "Route" }),
      ]);

      const intoFolder = await sendJson("/api/route-plans/route-1", "PATCH", {
        folderId: "folder-alps",
      });
      await expect(intoFolder.json()).resolves.toMatchObject({
        route: { folderId: "folder-alps" },
      });

      const outOfFolder = await sendJson("/api/route-plans/route-1", "PATCH", { folderId: null });
      await expect(outOfFolder.json()).resolves.toMatchObject({ route: { folderId: null } });
    });

    it("rejects an unknown route", async () => {
      const response = await sendJson("/api/route-plans/route-missing", "PATCH", { name: "Name" });

      expect(response.status).toBe(404);
      await expect(response.json()).resolves.toStrictEqual({ error: "route_not_found" });
    });

    it("rejects an unknown folder", async () => {
      await insertRoute({ id: "route-1", name: "Route" }).run();

      const response = await sendJson("/api/route-plans/route-1", "PATCH", {
        folderId: "folder-missing",
      });

      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toStrictEqual({ error: "unknown_folder" });
    });

    it("rejects an empty or invalid body", async () => {
      await insertRoute({ id: "route-1", name: "Route" }).run();

      const empty = await sendJson("/api/route-plans/route-1", "PATCH", {});
      expect(empty.status).toBe(400);
      await expect(empty.json()).resolves.toStrictEqual({ error: "invalid_route" });

      const duplicate = await sendJson("/api/route-plans/route-1", "PATCH", {
        points: [createPoint("same"), createPoint("same")],
      });
      expect(duplicate.status).toBe(400);
      await expect(duplicate.json()).resolves.toStrictEqual({ error: "invalid_route" });
    });

    it("rejects a cross-site browser request", async () => {
      await insertRoute({ id: "route-1", name: "Route" }).run();

      const response = await request("/api/route-plans/route-1", {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          "sec-fetch-site": "cross-site",
        },
        body: JSON.stringify({ name: "Forged" }),
      });

      expect(response.status).toBe(403);
      await expect(response.json()).resolves.toStrictEqual({ error: "cross_site_request" });
    });
  });

  describe("DELETE /:routeId", () => {
    it("deletes a route", async () => {
      await insertRoute({ id: "route-1", name: "Route" }).run();

      const response = await request("/api/route-plans/route-1", { method: "DELETE" });

      expect(response.status).toBe(204);
      await expect(response.text()).resolves.toBe("");
      await expect(readRoutes()).resolves.toMatchObject({ routes: [] });
    });

    it("rejects an unknown route", async () => {
      const response = await request("/api/route-plans/route-missing", { method: "DELETE" });

      expect(response.status).toBe(404);
      await expect(response.json()).resolves.toStrictEqual({ error: "route_not_found" });
    });

    it("rejects a cross-site browser request", async () => {
      await insertRoute({ id: "route-1", name: "Route" }).run();

      const response = await request("/api/route-plans/route-1", {
        method: "DELETE",
        headers: { origin: "https://evil.example" },
      });

      expect(response.status).toBe(403);
      await expect(response.json()).resolves.toStrictEqual({ error: "cross_site_request" });
    });
  });

  describe("POST /folders", () => {
    it("creates a folder with a trimmed name", async () => {
      const response = await sendJson("/api/route-plans/folders", "POST", { name: "  Alps  " });

      expect(response.status).toBe(201);
      expect(response.headers.get("cache-control")).toBe("no-store");

      const payload = parseRouteFolderResponse(await response.json());

      expect(payload).not.toBeNull();
      expect(payload?.folder).toMatchObject({ name: "Alps" });
      expect(payload?.folder.id).toStrictEqual(expect.any(String));
      await expect(readRoutes()).resolves.toMatchObject({ folders: [{ name: "Alps" }] });
    });

    it("rejects an invalid name", async () => {
      const response = await sendJson("/api/route-plans/folders", "POST", {
        name: "x".repeat(MAX_FOLDER_NAME_LENGTH + 1),
      });

      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toStrictEqual({ error: "invalid_folder" });
    });

    it("rejects a duplicate folder name case-insensitively", async () => {
      await insertFolder("folder-alps", "Alps").run();

      const response = await sendJson("/api/route-plans/folders", "POST", { name: "alps" });

      expect(response.status).toBe(409);
      await expect(response.json()).resolves.toStrictEqual({ error: "folder_name_taken" });
    });

    it("rejects the request once the folder limit is reached", async () => {
      await database.batch(
        Array.from({ length: MAX_FOLDERS }, (_, index) =>
          insertFolder(`folder-${index}`, `Folder ${index}`),
        ),
      );

      const response = await sendJson("/api/route-plans/folders", "POST", {
        name: "One too many",
      });

      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toStrictEqual({ error: "invalid_folder" });
    });
  });

  describe("PATCH /folders/:folderId", () => {
    it("renames a folder", async () => {
      await insertFolder("folder-alps", "Alps").run();

      const response = await sendJson("/api/route-plans/folders/folder-alps", "PATCH", {
        name: "  Eastern Alps  ",
      });

      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toMatchObject({ folder: { name: "Eastern Alps" } });
    });

    it("allows the folder to keep its own name", async () => {
      await insertFolder("folder-alps", "Alps").run();

      const response = await sendJson("/api/route-plans/folders/folder-alps", "PATCH", {
        name: "alps",
      });

      expect(response.status).toBe(200);
    });

    it("rejects a name another folder already uses", async () => {
      await database.batch([
        insertFolder("folder-alps", "Alps"),
        insertFolder("folder-tatry", "Tatry"),
      ]);

      const response = await sendJson("/api/route-plans/folders/folder-tatry", "PATCH", {
        name: "alps",
      });

      expect(response.status).toBe(409);
      await expect(response.json()).resolves.toStrictEqual({ error: "folder_name_taken" });
    });

    it("rejects an unknown folder", async () => {
      const response = await sendJson("/api/route-plans/folders/folder-missing", "PATCH", {
        name: "Name",
      });

      expect(response.status).toBe(404);
      await expect(response.json()).resolves.toStrictEqual({ error: "folder_not_found" });
    });
  });

  describe("PATCH /folders/:folderId/visibility", () => {
    it("shows or hides every route in the folder and leaves other routes alone", async () => {
      await database.batch([
        insertFolder("folder-alps", "Alps"),
        insertRoute({ id: "route-1", name: "One", folderId: "folder-alps" }),
        insertRoute({ id: "route-2", name: "Two", folderId: "folder-alps" }),
        insertRoute({ id: "route-3", name: "Three" }),
      ]);

      const response = await sendJson("/api/route-plans/folders/folder-alps/visibility", "PATCH", {
        visible: false,
      });

      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toBe("no-store");

      const payload = parseRoutesResponse(await response.json());

      expect(payload?.routes.map((route) => route.id).toSorted()).toStrictEqual([
        "route-1",
        "route-2",
      ]);
      expect(payload?.routes.every((route) => !route.visible)).toBe(true);

      const routes = (await readRoutes()).routes;
      expect(routes.find((route) => route.id === "route-3")?.visible).toBe(true);
    });

    it("rejects an unknown folder", async () => {
      const response = await sendJson(
        "/api/route-plans/folders/folder-missing/visibility",
        "PATCH",
        {
          visible: false,
        },
      );

      expect(response.status).toBe(404);
      await expect(response.json()).resolves.toStrictEqual({ error: "folder_not_found" });
    });

    it("rejects a non-boolean body", async () => {
      await insertFolder("folder-alps", "Alps").run();

      const response = await sendJson("/api/route-plans/folders/folder-alps/visibility", "PATCH", {
        visible: "no",
      });

      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toStrictEqual({ error: "invalid_folder" });
    });
  });

  describe("DELETE /folders/:folderId", () => {
    it("deletes a folder and leaves its routes unfiled", async () => {
      await database.batch([
        insertFolder("folder-alps", "Alps"),
        insertRoute({ id: "route-1", name: "Route", folderId: "folder-alps" }),
      ]);

      const response = await request("/api/route-plans/folders/folder-alps", { method: "DELETE" });

      expect(response.status).toBe(204);
      await expect(readRoutes()).resolves.toMatchObject({
        folders: [],
        routes: [{ id: "route-1", folderId: null }],
      });
    });

    it("rejects an unknown folder", async () => {
      const response = await request("/api/route-plans/folders/folder-missing", {
        method: "DELETE",
      });

      expect(response.status).toBe(404);
      await expect(response.json()).resolves.toStrictEqual({ error: "folder_not_found" });
    });
  });
});
