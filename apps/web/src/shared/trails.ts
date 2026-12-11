/**
 * App-level view of the trail wire types. The schemas and inferred types live
 * in `@app/contracts`; this module only re-exports them and holds the empty
 * GeoJSON collection used to initialise the map source.
 */

import type { TrailCollection } from "@app/contracts";

export type { TrailBbox, TrailCollection, TrailFeature } from "@app/contracts";

export const EMPTY_TRAILS: TrailCollection = {
  type: "FeatureCollection",
  features: [],
};
