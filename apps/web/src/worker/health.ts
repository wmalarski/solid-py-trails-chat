import * as v from "valibot";

/**
 * Client ⇄ gateway contract for `GET /api/health`, collocated with the route
 * that serves it.
 */
const healthResponseSchema = v.object({
  ok: v.literal(true),
});

export type HealthResponse = v.InferOutput<typeof healthResponseSchema>;

/** Builds the health payload through Valibot so the route cannot drift from the contract. */
export const createHealthResponse = (): HealthResponse =>
  v.parse(healthResponseSchema, { ok: true });
