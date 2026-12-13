import * as v from "valibot";

/**
 * Client ⇄ gateway contract for `GET /api/route-plans`.
 *
 * The handler selects from D1 and builds its response through
 * {@link createRoutePlansResponse}, so the published payload cannot drift from
 * the schema the client will validate.
 */

const routeFolderSchema = v.object({
  id: v.string(),
  name: v.string(),
  createdAt: v.string(),
  updatedAt: v.string(),
});

const routePlanSchema = v.object({
  id: v.string(),
  name: v.string(),
  folderId: v.nullable(v.string()),
  /** Serialized planner points, stored as written by the planner. */
  points: v.string(),
  done: v.boolean(),
  visible: v.boolean(),
  createdAt: v.string(),
  updatedAt: v.string(),
});

const routePlansResponseSchema = v.object({
  folders: v.array(routeFolderSchema),
  plans: v.array(routePlanSchema),
});

export type RoutePlansResponse = v.InferOutput<typeof routePlansResponseSchema>;

/** Builds the route-plans payload through Valibot so the route matches the contract. */
export const createRoutePlansResponse = (input: RoutePlansResponse): RoutePlansResponse =>
  v.parse(routePlansResponseSchema, input);

/** Validates a raw response, returning `null` instead of throwing. */
export const parseRoutePlansResponse = (input: unknown): RoutePlansResponse | null => {
  const result = v.safeParse(routePlansResponseSchema, input);
  return result.success ? result.output : null;
};
