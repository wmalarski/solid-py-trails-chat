import * as v from "valibot";

/**
 * Wire contract for the gateway's trail endpoints.
 *
 * The Worker validates the `bbox` query with {@link trailBboxQuerySchema}, and
 * the map client validates every GeoJSON response with
 * {@link trailCollectionSchema}. Keep the two in step through this module.
 */

/** Web Mercator's latitude limit; the map cannot display anything beyond it. */
export const MAX_TRAIL_LATITUDE = 85.05112878;
export const MAX_TRAIL_LONGITUDE = 180;

/** Reject overly broad boxes before they turn into an expensive Overpass query. */
export const MAX_TRAIL_BBOX_SPAN_DEGREES = 4;

export const trailLongitudeSchema = v.pipe(
  v.number(),
  v.finite(),
  v.minValue(-MAX_TRAIL_LONGITUDE),
  v.maxValue(MAX_TRAIL_LONGITUDE),
);

export const trailLatitudeSchema = v.pipe(
  v.number(),
  v.finite(),
  v.minValue(-MAX_TRAIL_LATITUDE),
  v.maxValue(MAX_TRAIL_LATITUDE),
);

/** West, south, east, north in WGS84 degrees. */
export const trailBboxSchema = v.pipe(
  v.object({
    west: trailLongitudeSchema,
    south: trailLatitudeSchema,
    east: trailLongitudeSchema,
    north: trailLatitudeSchema,
  }),
  v.check((bbox) => bbox.west < bbox.east, "The west edge must be left of the east edge."),
  v.check((bbox) => bbox.south < bbox.north, "The south edge must be below the north edge."),
  v.check(
    (bbox) => bbox.east - bbox.west <= MAX_TRAIL_BBOX_SPAN_DEGREES,
    "The trail bounding box is too wide.",
  ),
  v.check(
    (bbox) => bbox.north - bbox.south <= MAX_TRAIL_BBOX_SPAN_DEGREES,
    "The trail bounding box is too tall.",
  ),
);

/**
 * Parses the `bbox=west,south,east,north` query value.
 *
 * Deliberately rejects antimeridian-crossing boxes: Overpass expects
 * `south,west,north,east` and cannot express a wrapped longitude range.
 */
export const trailBboxQuerySchema = v.pipe(
  v.string(),
  v.transform((value) => value.split(",").map((part) => part.trim())),
  v.length(4, "Expected west,south,east,north."),
  v.check(
    (parts) => parts.every((part) => part.length > 0),
    "Bounding box coordinates must not be empty.",
  ),
  v.transform((parts) => parts.map(Number)),
  v.transform(([west, south, east, north]) => ({ west, south, east, north })),
  trailBboxSchema,
);

export const trailFeaturePropertiesSchema = v.object({
  name: v.optional(v.nullable(v.string())),
  network: v.optional(v.nullable(v.string())),
  colour: v.optional(v.nullable(v.string())),
  osmcSymbol: v.optional(v.nullable(v.string())),
  distanceKm: v.optional(v.nullable(v.string())),
});

/** One `[longitude, latitude]` pair. */
export const trailPositionSchema = v.tuple([trailLongitudeSchema, trailLatitudeSchema]);

/** A drawable line needs at least two positions. */
export const trailLineSchema = v.pipe(v.array(trailPositionSchema), v.minLength(2));

export const trailMultiLineStringSchema = v.object({
  type: v.literal("MultiLineString"),
  coordinates: v.pipe(v.array(trailLineSchema), v.minLength(1)),
});

export const trailFeatureSchema = v.object({
  type: v.literal("Feature"),
  /** Prefixed OSM id (`r123` / `w123`) so relation and way ids cannot collide. */
  id: v.optional(v.union([v.string(), v.number()])),
  properties: trailFeaturePropertiesSchema,
  geometry: trailMultiLineStringSchema,
});

export const trailCollectionSchema = v.object({
  type: v.literal("FeatureCollection"),
  features: v.array(trailFeatureSchema),
});

export type TrailBbox = v.InferOutput<typeof trailBboxSchema>;
export type TrailFeatureProperties = v.InferOutput<typeof trailFeaturePropertiesSchema>;
export type TrailPosition = v.InferOutput<typeof trailPositionSchema>;
export type TrailFeature = v.InferOutput<typeof trailFeatureSchema>;
export type TrailCollection = v.InferOutput<typeof trailCollectionSchema>;

/** Parses a raw `bbox` query string, returning `null` instead of throwing. */
export const parseTrailBboxQuery = (input: unknown): TrailBbox | null => {
  const result = v.safeParse(trailBboxQuerySchema, input);
  return result.success ? result.output : null;
};

/** Validates a GeoJSON response or cached tile, returning `null` when it is malformed. */
export const parseTrailCollection = (input: unknown): TrailCollection | null => {
  const result = v.safeParse(trailCollectionSchema, input);
  return result.success ? result.output : null;
};
