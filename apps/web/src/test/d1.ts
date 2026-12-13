import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { Miniflare } from "miniflare";

/**
 * Real D1 for Worker tests.
 *
 * Miniflare runs the same SQLite-backed D1 implementation as `wrangler dev`, so
 * a test can apply the checked-in Drizzle migrations and query through the
 * actual binding instead of stubbing Drizzle methods.
 */
const MIGRATIONS_DIRECTORY = fileURLToPath(new URL("../../drizzle/", import.meta.url));

export type TestDatabase = Awaited<ReturnType<Miniflare["getD1Database"]>>;

const applyMigrations = async (database: TestDatabase) => {
  const files = readdirSync(MIGRATIONS_DIRECTORY)
    .filter((file) => file.endsWith(".sql"))
    .toSorted();

  for (const file of files) {
    const sql = readFileSync(join(MIGRATIONS_DIRECTORY, file), "utf8");
    const statements = sql
      .split("--> statement-breakpoint")
      .map((statement) => statement.trim())
      .filter((statement) => statement.length > 0);

    for (const statement of statements) {
      await database.prepare(statement).run();
    }
  }
};

/** Starts an in-memory D1 database with every generated migration applied. */
export const createTestDatabase = async () => {
  const miniflare = new Miniflare({
    workers: [
      {
        config: {
          name: "route-plans-test",
          compatibilityDate: "2026-12-08",
          env: { DB: { type: "d1", id: "route-plans-test" } },
        },
        // A placeholder entrypoint; tests reach D1 through the binding below.
        legacy: {
          serviceWorkerScript:
            'addEventListener("fetch", (event) => event.respondWith(new Response(null)));',
        },
      },
    ],
  });

  try {
    const database = await miniflare.getD1Database("DB");
    await applyMigrations(database);

    return { database, dispose: () => miniflare.dispose() };
  } catch (error) {
    await miniflare.dispose();
    throw error;
  }
};
