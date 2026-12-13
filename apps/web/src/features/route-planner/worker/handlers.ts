import { asc, desc } from "drizzle-orm/sql/expressions/select";
import { createFactory } from "hono/factory";

import { createDatabase } from "~/db/client";
import { routeFolders, routePlans } from "~/db/schema";

import { createRoutePlansResponse } from "./contract";

/** Handlers written outside the router still see `Env` through the factory. */
const factory = createFactory<{ Bindings: Env }>();

/**
 * Returns every saved folder and route plan.
 *
 * Folders are alphabetical for the sidebar; plans are newest first so the list
 * opens on the most recently created plan. The contract validates the payload
 * before it leaves the Worker.
 */
export const getRoutePlans = factory.defineHandler(async (context) => {
  const database = createDatabase(context.env.prod_d1_trails);
  const [folders, plans] = await Promise.all([
    database.select().from(routeFolders).orderBy(asc(routeFolders.name)),
    database.select().from(routePlans).orderBy(desc(routePlans.createdAt)),
  ]);

  return context.json(createRoutePlansResponse({ folders, plans }));
});
