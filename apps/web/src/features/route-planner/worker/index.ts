import { Hono } from "hono";

import { getRoutePlans } from "./handlers";

/** `/api/route-plans` — saved route folders and plans from D1. */
const routePlans = new Hono<{ Bindings: Env }>().get("/", getRoutePlans);

export default routePlans;
