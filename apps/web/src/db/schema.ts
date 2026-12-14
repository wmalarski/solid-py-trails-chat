import { desc } from "drizzle-orm/sql/expressions/select";
import { sql } from "drizzle-orm/sql/sql";
import {
  check,
  customType,
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

/**
 * D1 schema for saved route plans.
 *
 * The tables live in `apps/web/drizzle` as generated SQL migrations. Change
 * this module, run `pnpm --filter @app/web db:generate`, and apply the new
 * migration with `db:migrate:local` or `db:migrate:remote`.
 */

/**
 * SQLite has no per-column collation builder in Drizzle, so the folder name
 * declares `COLLATE NOCASE` through its column type. The unique index below
 * then compares names case-insensitively, exactly like the original schema.
 */
const nocaseText = customType<{ data: string; driverData: string }>({
  dataType: () => "text collate nocase",
});

export const routeFolders = sqliteTable(
  "route_folders",
  {
    id: text("id").primaryKey(),
    name: nocaseText("name").notNull(),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [uniqueIndex("route_folders_name_unique").on(table.name)],
);

export const routePlans = sqliteTable(
  "route_plans",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    folderId: text("folder_id").references(() => routeFolders.id, {
      onDelete: "set null",
    }),
    points: text("points").notNull(),
    /**
     * Routed line through the stops, as validated JSON: coordinates,
     * distance, and elevation totals. `null` until the router answers, and
     * for routes saved before routing existed.
     */
    geometry: text("geometry"),
    done: integer("done", { mode: "boolean" }).notNull().default(false),
    visible: integer("visible", { mode: "boolean" }).notNull().default(true),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    index("route_plans_folder_id_index").on(table.folderId),
    index("route_plans_created_at_index").on(desc(table.createdAt)),
    check("route_plans_done_check", sql`${table.done} in (0, 1)`),
    check("route_plans_visible_check", sql`${table.visible} in (0, 1)`),
  ],
);
