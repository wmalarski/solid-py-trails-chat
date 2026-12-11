import { Hono } from "hono";
import { getTrails } from "./handlers";

/** `/api/trails` — edge-cached Overpass proxy that feeds the map viewport. */
const trails = new Hono<{ Bindings: Env }>().get("/", getTrails);

export default trails;
