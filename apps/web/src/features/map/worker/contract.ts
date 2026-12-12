import * as v from "valibot";

/**
 * Client ⇄ gateway contract for the map's trail endpoint, collocated with the
 * handler that serves it.
 *
 * The Worker validates the `bbox` query with {@link trailBboxQuerySchema}, and
 * the map client validates every GeoJSON response with
 * {@link trailCollectionSchema}. Both sides import this module, so the route
 * and the viewport loader speak one schema.
 */

/** Web Mercator's latitude limit; the map cannot display anything beyond it. */
const MAX_TRAIL_LATITUDE = 85.05112878;
const MAX_TRAIL_LONGITUDE = 180;

/** Reject overly broad boxes before they turn into an expensive upstream query. */
const MAX_TRAIL_BBOX_SPAN_DEGREES = 4;

const trailLongitudeSchema = v.pipe(
  v.number(),
  v.finite(),
  v.minValue(-MAX_TRAIL_LONGITUDE),
  v.maxValue(MAX_TRAIL_LONGITUDE),
);

const trailLatitudeSchema = v.pipe(
  v.number(),
  v.finite(),
  v.minValue(-MAX_TRAIL_LATITUDE),
  v.maxValue(MAX_TRAIL_LATITUDE),
);

/** West, south, east, north in WGS84 degrees. */
const trailBboxSchema = v.pipe(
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
 * Deliberately rejects antimeridian-crossing boxes: the upstream trail API
 * takes one projected bounding box and cannot express a wrapped longitude
 * range.
 */
const trailBboxQuerySchema = v.pipe(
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

const trailFeaturePropertiesSchema = v.object({
  name: v.optional(v.nullable(v.string())),
  network: v.optional(v.nullable(v.string())),
  colour: v.optional(v.nullable(v.string())),
  osmcSymbol: v.optional(v.nullable(v.string())),
  distanceKm: v.optional(v.nullable(v.string())),
});

/** One `[longitude, latitude]` pair. */
const trailPositionSchema = v.tuple([trailLongitudeSchema, trailLatitudeSchema]);

/** A drawable line needs at least two positions. */
const trailLineSchema = v.pipe(v.array(trailPositionSchema), v.minLength(2));

const trailMultiLineStringSchema = v.object({
  type: v.literal("MultiLineString"),
  coordinates: v.pipe(v.array(trailLineSchema), v.minLength(1)),
});

const trailFeatureSchema = v.object({
  type: v.literal("Feature"),
  /** Prefixed OSM id (`r123` / `w123`) so relation and way ids cannot collide. */
  id: v.optional(v.union([v.string(), v.number()])),
  properties: trailFeaturePropertiesSchema,
  geometry: trailMultiLineStringSchema,
});

const trailCollectionSchema = v.object({
  type: v.literal("FeatureCollection"),
  features: v.array(trailFeatureSchema),
});

export type TrailBbox = v.InferOutput<typeof trailBboxSchema>;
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
