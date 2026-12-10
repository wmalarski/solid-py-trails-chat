import { onCleanup } from "solid-js";

/** Demo extract committed under `public/data`; replace with the regional PMTiles pipeline. */
export const TRAILS_URL = "/data/trails-demo.geojson";

const TRAILS_TIMEOUT_MS = 15_000;

type TrailFeature = {
  type: "Feature";
  id: number;
  properties: {
    name?: string | null;
    network?: string | null;
    colour?: string | null;
    osmcSymbol?: string | null;
    distanceKm?: string | null;
  };
  geometry: {
    type: "MultiLineString";
    coordinates: [number, number][][];
  };
};

export type TrailCollection = {
  type: "FeatureCollection";
  features: TrailFeature[];
};

export type TrailBounds = [[number, number], [number, number]];

/** Loads the demo collection, aborting on unmount or when the request stalls. */
export const loadTrails = async (): Promise<TrailCollection> => {
  const controller = new AbortController();
  onCleanup(() => controller.abort());

  const response = await fetch(TRAILS_URL, {
    signal: AbortSignal.any([controller.signal, AbortSignal.timeout(TRAILS_TIMEOUT_MS)]),
  });

  if (!response.ok) {
    throw new Error(`Trail data request failed (${response.status}).`);
  }

  return response.json() as Promise<TrailCollection>;
};

/** Bounding box of every route, or `null` when the collection has no points. */
export const trailBounds = (data: TrailCollection): TrailBounds | null => {
  let west = Number.POSITIVE_INFINITY;
  let south = Number.POSITIVE_INFINITY;
  let east = Number.NEGATIVE_INFINITY;
  let north = Number.NEGATIVE_INFINITY;

  for (const feature of data.features) {
    for (const line of feature.geometry.coordinates) {
      for (const [lng, lat] of line) {
        west = Math.min(west, lng);
        south = Math.min(south, lat);
        east = Math.max(east, lng);
        north = Math.max(north, lat);
      }
    }
  }

  return west === Number.POSITIVE_INFINITY
    ? null
    : [
        [west, south],
        [east, north],
      ];
};
