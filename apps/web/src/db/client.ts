import { drizzle } from "drizzle-orm/d1";

import * as schema from "./schema";

/**
 * Creates a Drizzle client over the Worker's D1 binding.
 *
 * Call this per request: the binding is request-scoped, and Drizzle keeps no
 * connections of its own.
 */
export const createDatabase = (binding: D1Database) => drizzle(binding, { schema });
