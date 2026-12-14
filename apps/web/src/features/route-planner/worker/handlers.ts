import { and, eq, ne } from "drizzle-orm/sql/expressions/conditions";
import { asc, desc } from "drizzle-orm/sql/expressions/select";
import { count } from "drizzle-orm/sql/functions/aggregate";
import type { Context } from "hono";
import { createFactory } from "hono/factory";

import { createDatabase } from "~/db/client";
import { routeFolders, routePlans } from "~/db/schema";

import type { RoutePlan } from "./contract";
import {
  createRouteFolderResponse,
  createRoutePlanResponse,
  createRoutePlansResponse,
  createRoutePreviewResponse,
  createRoutesResponse,
  MAX_FOLDERS,
  MAX_ROUTES,
  parseCreateRouteJson,
  parseRouteFolderJson,
  parseRouteFolderVisibilityJson,
  parseRoutePreviewJson,
  parseStoredRouteGeometry,
  parseStoredRoutePoints,
  parseUpdateRouteJson,
  serializeRouteGeometry,
  serializeRoutePoints,
} from "./contract";
import { buildRoutePreview } from "./routing";

/** Handlers written outside the router still see `Env` through the factory. */
const factory = createFactory<{ Bindings: Env }>();

type Database = ReturnType<typeof createDatabase>;

type RouteRow = typeof routePlans.$inferSelect;

/** Stable error for a failed D1 read or write. */
const storageFailure = (context: Context<{ Bindings: Env }>) =>
  context.json({ error: "route_storage_failed" }, 500);

/** True when the unique folder-name index rejected the write. */
const FOLDER_NAME_CONFLICT = /route_folders_name_unique|unique constraint failed/iu;

const isFolderNameTaken = (error: unknown): boolean =>
  error instanceof Error && FOLDER_NAME_CONFLICT.test(error.message);

/** Converts a stored route row into the wire shape, or throws on corrupt points. */
const toRoutePlan = (row: RouteRow): RoutePlan => {
  const points = parseStoredRoutePoints(row.points);

  if (!points) {
    throw new Error(`Stored route ${row.id} has invalid points.`);
  }

  const { geometry, ...route } = row;

  // A corrupt routed line is decorative data; the stops still describe the
  // route, so fall back to the straight-line preview instead of failing.
  return { ...route, points, geometry: parseStoredRouteGeometry(geometry) };
};

const folderExists = async (database: Database, folderId: string): Promise<boolean> => {
  const [folder] = await database
    .select({ id: routeFolders.id })
    .from(routeFolders)
    .where(eq(routeFolders.id, folderId))
    .limit(1);

  return folder !== undefined;
};

const countRoutes = async (database: Database) => {
  const [row] = await database.select({ value: count() }).from(routePlans);
  return row?.value ?? 0;
};

const countFolders = async (database: Database) => {
  const [row] = await database.select({ value: count() }).from(routeFolders);
  return row?.value ?? 0;
};

/** Returns every saved folder and route plan. */
export const getRoutePlans = factory.defineHandler(async (context) => {
  const database = createDatabase(context.env.prod_d1_trails);

  try {
    // Folders are alphabetical for the sidebar; routes are newest first so the
    // list opens on the most recently created route.
    const [folderRows, routeRows] = await Promise.all([
      database.select().from(routeFolders).orderBy(asc(routeFolders.name)),
      database.select().from(routePlans).orderBy(desc(routePlans.createdAt)),
    ]);

    return context.json(
      createRoutePlansResponse({
        folders: folderRows,
        routes: routeRows.map((row) => toRoutePlan(row)),
      }),
    );
  } catch {
    return storageFailure(context);
  }
});

/** Pins a route through the configured hiking router and returns the routed line. */
export const previewRoute = factory.defineHandler(async (context) => {
  const input = parseRoutePreviewJson(await context.req.text());

  if (!input) {
    return context.json({ error: "invalid_route_preview" }, 400);
  }

  try {
    const route = await buildRoutePreview(input, {
      endpoint: context.env.ROUTING_API_URL || undefined,
      profile: context.env.ROUTING_PROFILE || undefined,
    });

    if (!route) {
      return context.json({ error: "route_not_found" }, 422);
    }

    return context.json(createRoutePreviewResponse({ route }));
  } catch (error) {
    return context.json(
      {
        error: "routing_unavailable",
        message: error instanceof Error ? error.message : "Routing request failed.",
      },
      502,
    );
  }
});

/** Creates one route from a validated JSON body. */
export const createRoutePlan = factory.defineHandler(async (context) => {
  const input = parseCreateRouteJson(await context.req.text());

  if (!input) {
    return context.json({ error: "invalid_route" }, 400);
  }

  const database = createDatabase(context.env.prod_d1_trails);

  try {
    if ((await countRoutes(database)) >= MAX_ROUTES) {
      return context.json({ error: "invalid_route" }, 400);
    }

    if (input.folderId !== null && !(await folderExists(database, input.folderId))) {
      return context.json({ error: "unknown_folder" }, 400);
    }

    const now = new Date().toISOString();
    const [row] = await database
      .insert(routePlans)
      .values({
        id: crypto.randomUUID(),
        name: input.name,
        folderId: input.folderId,
        points: serializeRoutePoints(input.points),
        geometry: input.geometry === null ? null : serializeRouteGeometry(input.geometry),
        done: input.done,
        visible: input.visible,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    if (!row) {
      return storageFailure(context);
    }

    return context.json(createRoutePlanResponse({ route: toRoutePlan(row) }), 201);
  } catch {
    return storageFailure(context);
  }
});

/** Applies a partial route update. */
export const updateRoutePlan = factory.defineHandler(async (context) => {
  const routeId = context.req.param("routeId") ?? "";
  const input = parseUpdateRouteJson(await context.req.text());

  if (!input) {
    return context.json({ error: "invalid_route" }, 400);
  }

  const database = createDatabase(context.env.prod_d1_trails);

  try {
    const [existing] = await database
      .select({ id: routePlans.id })
      .from(routePlans)
      .where(eq(routePlans.id, routeId))
      .limit(1);

    if (!existing) {
      return context.json({ error: "route_not_found" }, 404);
    }

    if (
      input.folderId !== undefined &&
      input.folderId !== null &&
      !(await folderExists(database, input.folderId))
    ) {
      return context.json({ error: "unknown_folder" }, 400);
    }

    const [row] = await database
      .update(routePlans)
      .set({
        ...(input.name === undefined ? {} : { name: input.name }),
        ...(input.folderId === undefined ? {} : { folderId: input.folderId }),
        ...(input.points === undefined ? {} : { points: serializeRoutePoints(input.points) }),
        ...(input.geometry === undefined
          ? {}
          : {
              geometry: input.geometry === null ? null : serializeRouteGeometry(input.geometry),
            }),
        ...(input.done === undefined ? {} : { done: input.done }),
        ...(input.visible === undefined ? {} : { visible: input.visible }),
        updatedAt: new Date().toISOString(),
      })
      .where(eq(routePlans.id, routeId))
      .returning();

    if (!row) {
      return context.json({ error: "route_not_found" }, 404);
    }

    return context.json(createRoutePlanResponse({ route: toRoutePlan(row) }));
  } catch {
    return storageFailure(context);
  }
});

/** Deletes one route. */
export const deleteRoutePlan = factory.defineHandler(async (context) => {
  const routeId = context.req.param("routeId") ?? "";
  const database = createDatabase(context.env.prod_d1_trails);

  try {
    const [row] = await database
      .delete(routePlans)
      .where(eq(routePlans.id, routeId))
      .returning({ id: routePlans.id });

    if (!row) {
      return context.json({ error: "route_not_found" }, 404);
    }

    return context.body(null, 204);
  } catch {
    return storageFailure(context);
  }
});

/** Creates one folder from a validated JSON body. */
export const createRouteFolder = factory.defineHandler(async (context) => {
  const input = parseRouteFolderJson(await context.req.text());

  if (!input) {
    return context.json({ error: "invalid_folder" }, 400);
  }

  const database = createDatabase(context.env.prod_d1_trails);

  try {
    if ((await countFolders(database)) >= MAX_FOLDERS) {
      return context.json({ error: "invalid_folder" }, 400);
    }

    const [duplicate] = await database
      .select({ id: routeFolders.id })
      .from(routeFolders)
      .where(eq(routeFolders.name, input.name))
      .limit(1);

    if (duplicate) {
      return context.json({ error: "folder_name_taken" }, 409);
    }

    const now = new Date().toISOString();
    const [row] = await database
      .insert(routeFolders)
      .values({
        id: crypto.randomUUID(),
        name: input.name,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    if (!row) {
      return storageFailure(context);
    }

    return context.json(createRouteFolderResponse({ folder: row }), 201);
  } catch (error) {
    return isFolderNameTaken(error)
      ? context.json({ error: "folder_name_taken" }, 409)
      : storageFailure(context);
  }
});

/** Renames one folder. */
export const updateRouteFolder = factory.defineHandler(async (context) => {
  const folderId = context.req.param("folderId") ?? "";
  const input = parseRouteFolderJson(await context.req.text());

  if (!input) {
    return context.json({ error: "invalid_folder" }, 400);
  }

  const database = createDatabase(context.env.prod_d1_trails);

  try {
    const [existing] = await database
      .select({ id: routeFolders.id })
      .from(routeFolders)
      .where(eq(routeFolders.id, folderId))
      .limit(1);

    if (!existing) {
      return context.json({ error: "folder_not_found" }, 404);
    }

    const [duplicate] = await database
      .select({ id: routeFolders.id })
      .from(routeFolders)
      .where(and(eq(routeFolders.name, input.name), ne(routeFolders.id, folderId)))
      .limit(1);

    if (duplicate) {
      return context.json({ error: "folder_name_taken" }, 409);
    }

    const [row] = await database
      .update(routeFolders)
      .set({ name: input.name, updatedAt: new Date().toISOString() })
      .where(eq(routeFolders.id, folderId))
      .returning();

    if (!row) {
      return context.json({ error: "folder_not_found" }, 404);
    }

    return context.json(createRouteFolderResponse({ folder: row }));
  } catch (error) {
    return isFolderNameTaken(error)
      ? context.json({ error: "folder_name_taken" }, 409)
      : storageFailure(context);
  }
});

/** Shows or hides every route in one folder. */
export const updateRouteFolderVisibility = factory.defineHandler(async (context) => {
  const folderId = context.req.param("folderId") ?? "";
  const input = parseRouteFolderVisibilityJson(await context.req.text());

  if (!input) {
    return context.json({ error: "invalid_folder" }, 400);
  }

  const database = createDatabase(context.env.prod_d1_trails);

  try {
    if (!(await folderExists(database, folderId))) {
      return context.json({ error: "folder_not_found" }, 404);
    }

    const rows = await database
      .update(routePlans)
      .set({ visible: input.visible, updatedAt: new Date().toISOString() })
      .where(eq(routePlans.folderId, folderId))
      .returning();

    return context.json(createRoutesResponse({ routes: rows.map((row) => toRoutePlan(row)) }));
  } catch {
    return storageFailure(context);
  }
});

/** Deletes one folder; its routes become unfiled through the schema's `set null`. */
export const deleteRouteFolder = factory.defineHandler(async (context) => {
  const folderId = context.req.param("folderId") ?? "";
  const database = createDatabase(context.env.prod_d1_trails);

  try {
    const [row] = await database
      .delete(routeFolders)
      .where(eq(routeFolders.id, folderId))
      .returning({ id: routeFolders.id });

    if (!row) {
      return context.json({ error: "folder_not_found" }, 404);
    }

    return context.body(null, 204);
  } catch {
    return storageFailure(context);
  }
});
