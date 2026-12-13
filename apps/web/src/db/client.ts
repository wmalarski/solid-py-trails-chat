import { drizzle } from "drizzle-orm/d1";

/**
 * Creates a Drizzle client over the Worker's D1 binding.
 *
 * Call this per request: the binding is request-scoped, and Drizzle keeps no
 * connections of its own.
 *
 * Drizzle 1 builds relational queries from `defineRelations()` passed as
 * `relations`; this app only uses the core query builder, so the config is
 * intentionally empty.
 */
export const createDatabase = (binding: D1Database) => drizzle(binding);
