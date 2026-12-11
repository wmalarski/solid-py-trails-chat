import * as v from "valibot";

/** Payload of the Worker's liveness probe. */
export const healthResponseSchema = v.object({
  ok: v.literal(true),
});

export type HealthResponse = v.InferOutput<typeof healthResponseSchema>;

/** Builds the health payload through Valibot so the route cannot drift from the contract. */
export const createHealthResponse = (): HealthResponse =>
  v.parse(healthResponseSchema, { ok: true });
