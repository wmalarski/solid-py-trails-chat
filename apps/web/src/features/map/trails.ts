/**
 * Map-level view of the trail wire types, shared by the map client and worker.
 *
 * The schemas and inferred types live with the route in `./worker/contract`;
 * this module re-exports the types the views use and holds the empty GeoJSON
 * collection used to initialise the map source.
 */

import type { TrailCollection } from "./worker/contract";

export type { TrailBbox, TrailCollection, TrailFeature } from "./worker/contract";

export const EMPTY_TRAILS: TrailCollection = {
  type: "FeatureCollection",
  features: [],
};
