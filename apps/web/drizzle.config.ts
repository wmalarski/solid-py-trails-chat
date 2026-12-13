import { defineConfig } from "drizzle-kit";

/**
 * Drizzle Kit only generates migration SQL here; Wrangler applies it to D1.
 *
 * Keeping generation and application separate means local and remote runs use
 * the same `d1_migrations` bookkeeping as every other D1 project, and no
 * Cloudflare API token is needed to add a migration.
 */
export default defineConfig({
  dialect: "sqlite",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
});
