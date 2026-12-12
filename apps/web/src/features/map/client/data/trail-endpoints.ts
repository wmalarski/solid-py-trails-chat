import type { TrailBbox, TrailCollection, TrailFeature } from "~/features/map/trails";

import { featureIdHash } from "./trails";

/** One interactive trail start/end marker derived from an open route end. */
type TrailEndpointFeature = {
  type: "Feature";
  id: number;
  properties: TrailFeature["properties"];
  geometry: {
    type: "Point";
    coordinates: [number, number];
  };
};

export type TrailEndpointCollection = {
  type: "FeatureCollection";
  features: TrailEndpointFeature[];
};

export const EMPTY_TRAIL_ENDPOINTS: TrailEndpointCollection = {
  type: "FeatureCollection",
  features: [],
};

const insideBounds = (bounds: TrailBbox, [longitude, latitude]: [number, number]) =>
  longitude >= bounds.west &&
  longitude <= bounds.east &&
  latitude >= bounds.south &&
  latitude <= bounds.north;

const trailKey = (trail: TrailFeature) => {
  if (trail.id !== undefined && trail.id !== null) {
    return String(trail.id);
  }

  return trail.properties.name ?? "trail";
};

/**
 * Tile clipping can move the shared boundary point by a few metres between
 * neighbouring responses, so join endpoints within roughly 25 metres.
 */
const ENDPOINT_TOLERANCE = 0.00025;

type EndpointCluster = { coordinate: [number, number]; count: number };

const isNear = (left: [number, number], right: [number, number]) =>
  Math.abs(left[0] - right[0]) <= ENDPOINT_TOLERANCE &&
  Math.abs(left[1] - right[1]) <= ENDPOINT_TOLERANCE;

const gridKey = (longitude: number, latitude: number) =>
  `${Math.floor(longitude / ENDPOINT_TOLERANCE)}:${Math.floor(latitude / ENDPOINT_TOLERANCE)}`;

const findEndpoint = (
  grid: Map<string, EndpointCluster[]>,
  coordinate: [number, number],
): EndpointCluster | undefined => {
  const [longitude, latitude] = coordinate;
  const x = Math.floor(longitude / ENDPOINT_TOLERANCE);
  const y = Math.floor(latitude / ENDPOINT_TOLERANCE);

  for (let dx = -1; dx <= 1; dx += 1) {
    for (let dy = -1; dy <= 1; dy += 1) {
      const match = grid
        .get(`${x + dx}:${y + dy}`)
        ?.find((cluster) => isNear(cluster.coordinate, coordinate));

      if (match) {
        return match;
      }
    }
  }

  return undefined;
};

const countEndpoint = (grid: Map<string, EndpointCluster[]>, coordinate: [number, number]) => {
  const existing = findEndpoint(grid, coordinate);

  if (existing) {
    existing.count += 1;
    return;
  }

  const key = gridKey(coordinate[0], coordinate[1]);
  const cluster = { coordinate, count: 1 };
  const bucket = grid.get(key);

  if (bucket) {
    bucket.push(cluster);
  } else {
    grid.set(key, [cluster]);
  }
};

/** Clusters the endpoints of every clipped line so shared cuts become interior nodes. */
const endpointClusters = (trail: TrailFeature) => {
  const grid = new Map<string, EndpointCluster[]>();

  for (const line of trail.geometry.coordinates) {
    const first = line[0];
    const last = line.at(-1);

    if (!first || !last) {
      continue;
    }

    countEndpoint(grid, first);
    countEndpoint(grid, last);
  }

  return [...grid.values()].flat();
};

/**
 * Finds the open ends of each visible trail.
 *
 * The upstream API clips every route to the tile bbox, so one route arrives as
 * several pieces. Joining at shared endpoints turns interior tile cuts into
 * degree-2 nodes, leaving the route's actual open ends (and any spurs) as
 * degree-1 nodes. Endpoints outside the viewport are dropped: they are either
 * the outer edge of the padded tile set or a route end the user cannot see.
 */
export const trailEndpointCollection = (
  collection: TrailCollection,
  bounds: TrailBbox,
): TrailEndpointCollection => {
  const features: TrailEndpointFeature[] = [];

  for (const trail of collection.features) {
    const key = trailKey(trail);

    for (const { coordinate, count } of endpointClusters(trail)) {
      if (count !== 1 || !insideBounds(bounds, coordinate)) {
        continue;
      }

      features.push({
        type: "Feature",
        id: featureIdHash(`${key}:${coordinate[0]},${coordinate[1]}`),
        properties: trail.properties,
        geometry: { type: "Point", coordinates: coordinate },
      });
    }
  }

  return { type: "FeatureCollection", features };
};
