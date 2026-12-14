import type { RequestHandler } from "msw";
import { http, HttpResponse } from "msw/http";

import type { RoutePosition } from "~/features/route-planner/route-geometry";
import { elevationStats, lineDistanceMeters } from "~/features/route-planner/route-geometry";

import type {
  RouteFolder,
  RouteGeometry,
  RoutePlan,
  RoutePlanPoint,
  RouteSurfaceSection,
  RouteWaypoint,
} from "./contract";
import {
  createRouteFolderResponse,
  createRoutePlanResponse,
  createRoutePlansResponse,
  createRoutePreviewResponse,
  createRoutesResponse,
  parseCreateRouteJson,
  parseRouteFolderJson,
  parseRouteFolderVisibilityJson,
  parseRoutePreviewJson,
  parseUpdateRouteJson,
} from "./contract";

/** Same-origin endpoints owned by the route-planner feature. */
export const ROUTE_PLANS_ENDPOINT = "*/api/route-plans";

const SEED_CREATED_AT = "2026-01-01T08:00:00.000Z";
const ALPINE_FOLDER_ID = "folder-alpine";

const seedPoint = (key: string, name: string, coordinates: [number, number]): RoutePlanPoint => ({
  key,
  name,
  detail: null,
  kind: "place",
  coordinates,
});

const seedFolders: RouteFolder[] = [
  {
    id: ALPINE_FOLDER_ID,
    name: "Alpine",
    createdAt: SEED_CREATED_AT,
    updatedAt: SEED_CREATED_AT,
  },
  {
    id: "folder-coast",
    name: "Coast",
    createdAt: SEED_CREATED_AT,
    updatedAt: SEED_CREATED_AT,
  },
];

const seedRoutes: RoutePlan[] = [
  {
    id: "route-alta-via-1",
    name: "Alta Via 1",
    folderId: ALPINE_FOLDER_ID,
    points: [
      seedPoint("place:peak:101", "Giewont", [19.8972, 49.2513]),
      seedPoint("place:pass:102", "Kondracka Kopa", [19.9275, 49.2331]),
      seedPoint("place:hut:103", "Hala Kondratowa", [19.942, 49.245]),
    ],
    geometry: null,
    done: false,
    visible: true,
    createdAt: SEED_CREATED_AT,
    updatedAt: SEED_CREATED_AT,
  },
  {
    id: "route-tour-du-mont-blanc",
    name: "Tour du Mont Blanc",
    folderId: ALPINE_FOLDER_ID,
    points: [
      seedPoint("place:peak:201", "Mont Blanc", [6.8649, 45.8326]),
      seedPoint("place:pass:202", "Col de la Seigne", [6.8067, 45.7653]),
    ],
    geometry: null,
    done: true,
    visible: false,
    createdAt: SEED_CREATED_AT,
    updatedAt: SEED_CREATED_AT,
  },
  {
    id: "route-coastal-path",
    name: "Coastal path",
    folderId: null,
    points: [seedPoint("place:viewpoint:301", "Cap Ferrat", [7.328, 43.688])],
    geometry: null,
    done: false,
    visible: true,
    createdAt: SEED_CREATED_AT,
    updatedAt: SEED_CREATED_AT,
  },
];

const MOCK_SEGMENTS_PER_LEG = 6;

/** Deterministic terrain split so the chart's surface line always has all three land types. */
const createMockRouteSurfaces = (distanceMeters: number): RouteSurfaceSection[] => {
  if (distanceMeters <= 0) {
    return [];
  }

  const asphaltEnd = distanceMeters * 0.25;
  const pavedEnd = distanceMeters * 0.55;

  return [
    { type: "asphalt", startMeters: 0, endMeters: asphaltEnd },
    { type: "paved", startMeters: asphaltEnd, endMeters: pavedEnd },
    { type: "natural", startMeters: pavedEnd, endMeters: distanceMeters },
  ];
};

/**
 * Deterministic routed line for previews and tests. It rises over each leg and
 * returns to the start height, so ascent and descent are both non-zero and the
 * elevation chart has a shape to draw.
 */
export const createMockRouteGeometry = (waypoints: readonly RouteWaypoint[]): RouteGeometry => {
  const coordinates: RoutePosition[] = [];

  for (let legIndex = 0; legIndex < waypoints.length - 1; legIndex += 1) {
    const from = waypoints[legIndex];
    const to = waypoints[legIndex + 1];

    if (!from || !to) {
      continue;
    }

    for (let step = 0; step < MOCK_SEGMENTS_PER_LEG; step += 1) {
      const progress = step / MOCK_SEGMENTS_PER_LEG;
      coordinates.push([
        from[0] + (to[0] - from[0]) * progress,
        from[1] + (to[1] - from[1]) * progress,
        500 + 220 * Math.sin(progress * Math.PI),
      ]);
    }
  }

  const last = waypoints.at(-1);

  if (last) {
    coordinates.push([last[0], last[1], 500]);
  }

  const stats = elevationStats(coordinates);
  const distanceMeters = lineDistanceMeters(coordinates);

  return {
    coordinates,
    distanceMeters,
    ascentMeters: stats?.ascentMeters ?? null,
    descentMeters: stats?.descentMeters ?? null,
    surfaces: createMockRouteSurfaces(distanceMeters),
  };
};

/** Mutable state behind the handlers; tests can inspect it after a request. */
export type RoutePlannerMockState = {
  routes: RoutePlan[];
  folders: RouteFolder[];
  nextRouteId: number;
  nextFolderId: number;
  clock: number;
};

/** A fresh state clone for one test or story. */
export const createRoutePlannerMockState = (): RoutePlannerMockState => ({
  routes: structuredClone(seedRoutes),
  folders: structuredClone(seedFolders),
  nextRouteId: 1,
  nextFolderId: 1,
  clock: 0,
});

const timestamp = (state: RoutePlannerMockState) => {
  const date = new Date(Date.parse(SEED_CREATED_AT) + state.clock * 60_000);
  state.clock += 1;
  return date.toISOString();
};

const folderExists = (state: RoutePlannerMockState, folderId: string) =>
  state.folders.some((folder) => folder.id === folderId);

const folderNameTaken = (
  state: RoutePlannerMockState,
  name: string,
  exceptId: string | null = null,
) =>
  state.folders.some(
    (folder) => folder.id !== exceptId && folder.name.toLowerCase() === name.toLowerCase(),
  );

const invalidRoute = () => HttpResponse.json({ error: "invalid_route" }, { status: 400 });

const invalidFolder = () => HttpResponse.json({ error: "invalid_folder" }, { status: 400 });

/**
 * Stateful MSW handlers for `/api/route-plans`.
 *
 * The factory returns a new state per call, so a mutation-heavy test can start
 * from the seed data without inheriting routes another test created. The
 * default export keeps the Node suite's shared interception server useful for
 * read-only tests; override it with `server.use(...createRoutePlannerHandlers())`
 * when a test mutates data.
 */
export const createRoutePlannerHandlers = (
  state: RoutePlannerMockState = createRoutePlannerMockState(),
): RequestHandler[] => [
  http.get(ROUTE_PLANS_ENDPOINT, () =>
    HttpResponse.json(
      createRoutePlansResponse({
        routes: state.routes,
        folders: state.folders,
      }),
    ),
  ),

  http.post(`${ROUTE_PLANS_ENDPOINT}/folders`, async ({ request }) => {
    const input = parseRouteFolderJson(await request.text());

    if (!input) {
      return invalidFolder();
    }

    if (folderNameTaken(state, input.name)) {
      return HttpResponse.json({ error: "folder_name_taken" }, { status: 409 });
    }

    const now = timestamp(state);
    const folder: RouteFolder = {
      id: `folder-${state.nextFolderId}`,
      name: input.name,
      createdAt: now,
      updatedAt: now,
    };
    state.nextFolderId += 1;

    state.folders.push(folder);

    return HttpResponse.json(createRouteFolderResponse({ folder }), { status: 201 });
  }),

  http.patch(
    `${ROUTE_PLANS_ENDPOINT}/folders/:folderId/visibility`,
    async ({ params, request }) => {
      const input = parseRouteFolderVisibilityJson(await request.text());
      const folderId = String(params.folderId ?? "");

      if (!input) {
        return invalidFolder();
      }

      if (!folderExists(state, folderId)) {
        return HttpResponse.json({ error: "folder_not_found" }, { status: 404 });
      }

      const now = timestamp(state);
      state.routes = state.routes.map((route) =>
        route.folderId === folderId ? { ...route, visible: input.visible, updatedAt: now } : route,
      );

      return HttpResponse.json(
        createRoutesResponse({
          routes: state.routes.filter((route) => route.folderId === folderId),
        }),
      );
    },
  ),

  http.patch(`${ROUTE_PLANS_ENDPOINT}/folders/:folderId`, async ({ params, request }) => {
    const input = parseRouteFolderJson(await request.text());
    const folderId = String(params.folderId ?? "");

    if (!input) {
      return invalidFolder();
    }

    const folder = state.folders.find((candidate) => candidate.id === folderId);

    if (!folder) {
      return HttpResponse.json({ error: "folder_not_found" }, { status: 404 });
    }

    if (folderNameTaken(state, input.name, folderId)) {
      return HttpResponse.json({ error: "folder_name_taken" }, { status: 409 });
    }

    folder.name = input.name;
    folder.updatedAt = timestamp(state);

    return HttpResponse.json(createRouteFolderResponse({ folder }));
  }),

  http.delete(`${ROUTE_PLANS_ENDPOINT}/folders/:folderId`, ({ params }) => {
    const folderId = String(params.folderId ?? "");
    const index = state.folders.findIndex((folder) => folder.id === folderId);

    if (index === -1) {
      return HttpResponse.json({ error: "folder_not_found" }, { status: 404 });
    }

    state.folders.splice(index, 1);
    state.routes = state.routes.map((route) =>
      route.folderId === folderId ? { ...route, folderId: null } : route,
    );

    return new HttpResponse(null, { status: 204 });
  }),

  http.post(`${ROUTE_PLANS_ENDPOINT}/preview`, async ({ request }) => {
    const input = parseRoutePreviewJson(await request.text());

    if (!input) {
      return HttpResponse.json({ error: "invalid_route_preview" }, { status: 400 });
    }

    return HttpResponse.json(
      createRoutePreviewResponse({ route: createMockRouteGeometry(input.waypoints) }),
    );
  }),

  http.post(ROUTE_PLANS_ENDPOINT, async ({ request }) => {
    const input = parseCreateRouteJson(await request.text());

    if (!input) {
      return invalidRoute();
    }

    if (input.folderId !== null && !folderExists(state, input.folderId)) {
      return HttpResponse.json({ error: "unknown_folder" }, { status: 400 });
    }

    const now = timestamp(state);
    const route: RoutePlan = {
      id: `route-${state.nextRouteId}`,
      name: input.name,
      folderId: input.folderId,
      points: input.points,
      geometry: input.geometry,
      done: input.done,
      visible: input.visible,
      createdAt: now,
      updatedAt: now,
    };
    state.nextRouteId += 1;

    state.routes.unshift(route);

    return HttpResponse.json(createRoutePlanResponse({ route }), { status: 201 });
  }),

  http.patch(`${ROUTE_PLANS_ENDPOINT}/:routeId`, async ({ params, request }) => {
    const input = parseUpdateRouteJson(await request.text());
    const routeId = String(params.routeId ?? "");

    if (!input) {
      return invalidRoute();
    }

    const route = state.routes.find((candidate) => candidate.id === routeId);

    if (!route) {
      return HttpResponse.json({ error: "route_not_found" }, { status: 404 });
    }

    if (
      input.folderId !== undefined &&
      input.folderId !== null &&
      !folderExists(state, input.folderId)
    ) {
      return HttpResponse.json({ error: "unknown_folder" }, { status: 400 });
    }

    Object.assign(route, input, { updatedAt: timestamp(state) });

    return HttpResponse.json(createRoutePlanResponse({ route }));
  }),

  http.delete(`${ROUTE_PLANS_ENDPOINT}/:routeId`, ({ params }) => {
    const routeId = String(params.routeId ?? "");
    const index = state.routes.findIndex((route) => route.id === routeId);

    if (index === -1) {
      return HttpResponse.json({ error: "route_not_found" }, { status: 404 });
    }

    state.routes.splice(index, 1);

    return new HttpResponse(null, { status: 204 });
  }),
];

/** Shared handlers for the Node test server; mutation tests override these. */
export const routePlannerHandlers = createRoutePlannerHandlers();
