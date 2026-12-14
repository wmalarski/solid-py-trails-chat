import * as v from "valibot";

/**
 * Client ⇄ gateway contract for `/api/route-plans`.
 *
 * The router builds every response through the `create*` helpers and the client
 * validates every response with the matching `parse*` helper, so the published
 * payload cannot drift from the schema. Stored worker payloads (route points)
 * use the same schema when they are read back from D1.
 */

/** Longest route name, in characters. */
export const MAX_ROUTE_NAME_LENGTH = 120;

/** Longest folder name, in characters. */
export const MAX_FOLDER_NAME_LENGTH = 80;

/** Most points one route may hold. */
export const MAX_ROUTE_POINTS = 200;

/** Most saved routes the gateway will store. */
export const MAX_ROUTES = 200;

/** Most saved folders the gateway will store. */
export const MAX_FOLDERS = 100;

/** Every saved stop can also be a routing waypoint. */
const MAX_ROUTE_WAYPOINTS = MAX_ROUTE_POINTS;

/** Most positions a routed line may store after simplification. */
export const MAX_ROUTE_GEOMETRY_POINTS = 10_000;

/** Most surface sections a routed line may store after merging neighbours. */
const MAX_ROUTE_SURFACE_SECTIONS = 10_000;

/** Broad terrain categories used to colour the route surface line. */
export const ROUTE_TERRAIN_TYPES = ["asphalt", "paved", "natural", "unknown"] as const;

/** One terrain category on the route surface line. */
export type RouteTerrainType = (typeof ROUTE_TERRAIN_TYPES)[number];

/**
 * Hard cap on a route or folder request body, enforced before buffering.
 *
 * A saved route carries both its stops and the routed line, so this is larger
 * than a points-only body would need.
 */
export const MAX_ROUTE_REQUEST_BYTES = 512 * 1024;

const routePointKindSchema = v.picklist(["place", "endpoint", "custom"]);

const longitudeSchema = v.pipe(v.number(), v.finite(), v.minValue(-180), v.maxValue(180));

const latitudeSchema = v.pipe(v.number(), v.finite(), v.minValue(-90), v.maxValue(90));

/** One ordered stop, matching the planner's own point shape. */
const routePlanPointSchema = v.object({
  /** Stable identity of the underlying place or coordinate. */
  key: v.pipe(v.string(), v.minLength(1)),
  name: v.string(),
  detail: v.nullable(v.string()),
  kind: routePointKindSchema,
  /** `[longitude, latitude]`, matching GeoJSON axis order. */
  coordinates: v.tuple([longitudeSchema, latitudeSchema]),
});

const hasUniquePointKeys = (points: v.InferOutput<typeof routePlanPointSchema>[]): boolean => {
  const keys = new Set<string>();

  for (const point of points) {
    if (keys.has(point.key)) {
      return false;
    }

    keys.add(point.key);
  }

  return true;
};

/** Ordered route stops with unique keys and at most {@link MAX_ROUTE_POINTS}. */
const routePlanPointsSchema = v.pipe(
  v.array(routePlanPointSchema),
  v.maxLength(MAX_ROUTE_POINTS),
  v.check(hasUniquePointKeys),
);

/** Elevation in metres; `null` when the router had no elevation model there. */
const routeElevationSchema = v.pipe(v.number(), v.finite());

/** One routed position: longitude, latitude, and optional elevation. */
const routePositionSchema = v.tuple([
  longitudeSchema,
  latitudeSchema,
  v.nullable(routeElevationSchema),
]);

const routeTerrainTypeSchema = v.picklist(ROUTE_TERRAIN_TYPES);

/** A distance range along the route with one terrain type. */
const routeSurfaceSectionSchema = v.pipe(
  v.object({
    type: routeTerrainTypeSchema,
    startMeters: v.pipe(v.number(), v.finite(), v.minValue(0)),
    endMeters: v.pipe(v.number(), v.finite(), v.minValue(0)),
  }),
  v.check((section) => section.endMeters > section.startMeters),
);

const routeSurfacesSchema = v.pipe(
  v.array(routeSurfaceSectionSchema),
  v.maxLength(MAX_ROUTE_SURFACE_SECTIONS),
);

/** One distance range on the route surface line. */
export type RouteSurfaceSection = v.InferOutput<typeof routeSurfaceSectionSchema>;

/** A routed line and the walking statistics the router measured for it. */
const routeGeometrySchema = v.object({
  coordinates: v.pipe(
    v.array(routePositionSchema),
    v.minLength(2),
    v.maxLength(MAX_ROUTE_GEOMETRY_POINTS),
  ),
  distanceMeters: v.pipe(v.number(), v.finite(), v.minValue(0)),
  ascentMeters: v.nullable(v.pipe(v.number(), v.finite(), v.minValue(0))),
  descentMeters: v.nullable(v.pipe(v.number(), v.finite(), v.minValue(0))),
  // Routes saved before terrain data existed parse with no sections.
  surfaces: v.optional(routeSurfacesSchema, []),
});

/** A routed line as the map and the elevation profile read it. */
export type RouteGeometry = v.InferOutput<typeof routeGeometrySchema>;

/** A saved folder as returned by the gateway. */
const routeFolderSchema = v.object({
  id: v.string(),
  name: v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(MAX_FOLDER_NAME_LENGTH)),
  createdAt: v.string(),
  updatedAt: v.string(),
});

/** A saved folder. */
export type RouteFolder = v.InferOutput<typeof routeFolderSchema>;

/** A saved route as returned by the gateway. */
const routePlanSchema = v.object({
  id: v.string(),
  name: v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(MAX_ROUTE_NAME_LENGTH)),
  folderId: v.nullable(v.string()),
  points: routePlanPointsSchema,
  /** The routed line through the stops; `null` until the router answers. */
  geometry: v.nullable(routeGeometrySchema),
  done: v.boolean(),
  visible: v.boolean(),
  createdAt: v.string(),
  updatedAt: v.string(),
});

/** `GET /api/route-plans` and the shape the route list caches. */
const routePlansResponseSchema = v.object({
  routes: v.array(routePlanSchema),
  folders: v.array(routeFolderSchema),
});

/** `GET /api/route-plans` response. */
export type RoutePlansResponse = v.InferOutput<typeof routePlansResponseSchema>;

/** A single saved route. */
export type RoutePlan = v.InferOutput<typeof routePlanSchema>;

/** One ordered stop on a saved route. */
export type RoutePlanPoint = v.InferOutput<typeof routePlanPointSchema>;

const routePlanResponseSchema = v.object({ route: routePlanSchema });

/** `POST` and `PATCH /api/route-plans/:routeId` response. */
export type RoutePlanResponse = v.InferOutput<typeof routePlanResponseSchema>;

const routeWaypointSchema = v.tuple([longitudeSchema, latitudeSchema]);

const routePreviewRequestSchema = v.object({
  waypoints: v.pipe(v.array(routeWaypointSchema), v.minLength(2), v.maxLength(MAX_ROUTE_WAYPOINTS)),
});

/** `POST /api/route-plans/preview` request body. */
export type RoutePreviewInput = v.InferOutput<typeof routePreviewRequestSchema>;

/** One stop the router should connect, in `[longitude, latitude]` order. */
export type RouteWaypoint = v.InferOutput<typeof routeWaypointSchema>;

const routePreviewResponseSchema = v.object({ route: routeGeometrySchema });

/** `POST /api/route-plans/preview` response. */
export type RoutePreviewResponse = v.InferOutput<typeof routePreviewResponseSchema>;

const routesResponseSchema = v.object({ routes: v.array(routePlanSchema) });

/** `PATCH /api/route-plans/folders/:folderId/visibility` response. */
export type RoutesResponse = v.InferOutput<typeof routesResponseSchema>;

const routeFolderResponseSchema = v.object({ folder: routeFolderSchema });

/** `POST` and `PATCH /api/route-plans/folders/:folderId` response. */
export type RouteFolderResponse = v.InferOutput<typeof routeFolderResponseSchema>;

const routeNameSchema = v.pipe(
  v.string(),
  v.trim(),
  v.minLength(1),
  v.maxLength(MAX_ROUTE_NAME_LENGTH),
);

const folderNameSchema = v.pipe(
  v.string(),
  v.trim(),
  v.minLength(1),
  v.maxLength(MAX_FOLDER_NAME_LENGTH),
);

const createRouteSchema = v.object({
  name: routeNameSchema,
  folderId: v.optional(v.nullable(v.string()), null),
  points: routePlanPointsSchema,
  geometry: v.optional(v.nullable(routeGeometrySchema), null),
  done: v.optional(v.boolean(), false),
  visible: v.optional(v.boolean(), true),
});

/** `POST /api/route-plans` request body. */
export type CreateRouteInput = v.InferOutput<typeof createRouteSchema>;

const updateRouteSchema = v.pipe(
  v.partial(
    v.object({
      name: routeNameSchema,
      folderId: v.nullable(v.string()),
      points: routePlanPointsSchema,
      geometry: v.nullable(routeGeometrySchema),
      done: v.boolean(),
      visible: v.boolean(),
    }),
  ),
  // Drizzle cannot build an UPDATE with an empty SET clause; an empty patch is
  // also not a meaningful request.
  v.check((input) => Object.keys(input).length > 0),
);

/** `PATCH /api/route-plans/:routeId` request body. */
export type UpdateRouteInput = v.InferOutput<typeof updateRouteSchema>;

const routeFolderInputSchema = v.object({ name: folderNameSchema });

/** `POST /api/route-plans/folders` and `PATCH /api/route-plans/folders/:folderId`. */
export type RouteFolderInput = v.InferOutput<typeof routeFolderInputSchema>;

const routeFolderVisibilitySchema = v.object({ visible: v.boolean() });

/** `PATCH /api/route-plans/folders/:folderId/visibility` request body. */
export type RouteFolderVisibilityInput = v.InferOutput<typeof routeFolderVisibilitySchema>;

const routePointsJsonSchema = v.pipe(v.string(), v.parseJson(), routePlanPointsSchema);

/** Serializes points for the `points` text column. */
export const serializeRoutePoints = (points: RoutePlanPoint[]): string => JSON.stringify(points);

/** Parses the `points` text column, returning `null` for corrupt storage. */
export const parseStoredRoutePoints = (input: string): RoutePlanPoint[] | null => {
  const result = v.safeParse(routePointsJsonSchema, input);
  return result.success ? result.output : null;
};

const routeGeometryJsonSchema = v.pipe(v.string(), v.parseJson(), routeGeometrySchema);

/** Serializes routed geometry for the `geometry` text column. */
export const serializeRouteGeometry = (geometry: RouteGeometry): string => JSON.stringify(geometry);

/** Parses the `geometry` text column, returning `null` when it is absent or corrupt. */
export const parseStoredRouteGeometry = (input: string | null): RouteGeometry | null => {
  if (input === null) {
    return null;
  }

  const result = v.safeParse(routeGeometryJsonSchema, input);
  return result.success ? result.output : null;
};

/** Builds the route-plans payload through Valibot so the route matches the contract. */
export const createRoutePlansResponse = (input: RoutePlansResponse): RoutePlansResponse =>
  v.parse(routePlansResponseSchema, input);

/** Validates a raw route-plans response, returning `null` instead of throwing. */
export const parseRoutePlansResponse = (input: unknown): RoutePlansResponse | null => {
  const result = v.safeParse(routePlansResponseSchema, input);
  return result.success ? result.output : null;
};

/** Builds a single-route payload through Valibot. */
export const createRoutePlanResponse = (input: RoutePlanResponse): RoutePlanResponse =>
  v.parse(routePlanResponseSchema, input);

/** Validates a raw single-route response, returning `null` instead of throwing. */
export const parseRoutePlanResponse = (input: unknown): RoutePlanResponse | null => {
  const result = v.safeParse(routePlanResponseSchema, input);
  return result.success ? result.output : null;
};

/** Builds a routing-preview payload through Valibot. */
export const createRoutePreviewResponse = (input: RoutePreviewResponse): RoutePreviewResponse =>
  v.parse(routePreviewResponseSchema, input);

/** Validates a raw routing-preview response, returning `null` instead of throwing. */
export const parseRoutePreviewResponse = (input: unknown): RoutePreviewResponse | null => {
  const result = v.safeParse(routePreviewResponseSchema, input);
  return result.success ? result.output : null;
};

/** Builds a route-list payload through Valibot. */
export const createRoutesResponse = (input: RoutesResponse): RoutesResponse =>
  v.parse(routesResponseSchema, input);

/** Validates a raw route-list response, returning `null` instead of throwing. */
export const parseRoutesResponse = (input: unknown): RoutesResponse | null => {
  const result = v.safeParse(routesResponseSchema, input);
  return result.success ? result.output : null;
};

/** Builds a folder payload through Valibot. */
export const createRouteFolderResponse = (input: RouteFolderResponse): RouteFolderResponse =>
  v.parse(routeFolderResponseSchema, input);

/** Validates a raw folder response, returning `null` instead of throwing. */
export const parseRouteFolderResponse = (input: unknown): RouteFolderResponse | null => {
  const result = v.safeParse(routeFolderResponseSchema, input);
  return result.success ? result.output : null;
};

const createRouteJsonSchema = v.pipe(v.string(), v.parseJson(), createRouteSchema);

const routePreviewJsonSchema = v.pipe(v.string(), v.parseJson(), routePreviewRequestSchema);

/** Parses a `POST /api/route-plans/preview` body, returning `null` when invalid. */
export const parseRoutePreviewJson = (input: string): RoutePreviewInput | null => {
  const result = v.safeParse(routePreviewJsonSchema, input);
  return result.success ? result.output : null;
};

const updateRouteJsonSchema = v.pipe(v.string(), v.parseJson(), updateRouteSchema);

const routeFolderJsonSchema = v.pipe(v.string(), v.parseJson(), routeFolderInputSchema);

const routeFolderVisibilityJsonSchema = v.pipe(
  v.string(),
  v.parseJson(),
  routeFolderVisibilitySchema,
);

/** Parses a `POST /api/route-plans` body, returning `null` when it is invalid. */
export const parseCreateRouteJson = (input: string): CreateRouteInput | null => {
  const result = v.safeParse(createRouteJsonSchema, input);
  return result.success ? result.output : null;
};

/** Parses a `PATCH /api/route-plans/:routeId` body, returning `null` when invalid. */
export const parseUpdateRouteJson = (input: string): UpdateRouteInput | null => {
  const result = v.safeParse(updateRouteJsonSchema, input);
  return result.success ? result.output : null;
};

/** Parses a folder create/update body, returning `null` when it is invalid. */
export const parseRouteFolderJson = (input: string): RouteFolderInput | null => {
  const result = v.safeParse(routeFolderJsonSchema, input);
  return result.success ? result.output : null;
};

/** Parses a folder visibility body, returning `null` when it is invalid. */
export const parseRouteFolderVisibilityJson = (
  input: string,
): RouteFolderVisibilityInput | null => {
  const result = v.safeParse(routeFolderVisibilityJsonSchema, input);
  return result.success ? result.output : null;
};
