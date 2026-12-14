import { describe, expect, it } from "vite-plus/test";

import type { RoutePoint } from "~/features/route-planner/client/workspace/route-planner-model";

import {
  routeFeatureCollection,
  routeHoverFeatureCollection,
  routesFeatureCollection,
} from "./trail-map-route-geojson";

const point = (id: string, key = id, coordinates: [number, number] = [19, 49]): RoutePoint => ({
  id,
  key,
  name: id,
  detail: null,
  kind: "custom",
  coordinates,
});

describe("routeFeatureCollection", () => {
  it("omits the line until there are two points", () => {
    const collection = routeFeatureCollection([point("a")]);

    expect(collection.features).toHaveLength(1);
    expect(collection.features[0]?.geometry.type).toBe("Point");
  });

  it("orders the line coordinates and labels points by list position", () => {
    const collection = routeFeatureCollection([point("a"), point("b"), point("c")]);
    const line = collection.features[0];

    expect(line?.geometry).toStrictEqual({
      type: "LineString",
      coordinates: [
        [19, 49],
        [19, 49],
        [19, 49],
      ],
    });
    expect(collection.features.slice(1).map((feature) => feature.properties)).toStrictEqual([
      { kind: "point", order: 1, name: "a" },
      { kind: "point", order: 2, name: "b" },
      { kind: "point", order: 3, name: "c" },
    ]);
  });
});

describe("routeHoverFeatureCollection", () => {
  it("renders one point feature at the hovered position", () => {
    expect(routeHoverFeatureCollection([19.95, 49.22])).toStrictEqual({
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          properties: { kind: "hover" },
          geometry: { type: "Point", coordinates: [19.95, 49.22] },
        },
      ],
    });
  });

  it("clears the marker when there is no hover position", () => {
    expect(routeHoverFeatureCollection(null).features).toStrictEqual([]);
  });
});

describe("routesFeatureCollection", () => {
  it("draws one line per route and numbers each route's stops from one", () => {
    const collection = routesFeatureCollection([
      { points: [point("a", "a", [1, 1]), point("b", "b", [2, 2])] },
      { points: [point("c", "c", [3, 3]), point("d", "d", [4, 4])] },
    ]);

    expect(collection.features.map((feature) => feature.properties)).toStrictEqual([
      { kind: "line" },
      { kind: "point", order: 1, name: "a" },
      { kind: "point", order: 2, name: "b" },
      { kind: "line" },
      { kind: "point", order: 1, name: "c" },
      { kind: "point", order: 2, name: "d" },
    ]);
    expect(collection.features[3]?.geometry).toStrictEqual({
      type: "LineString",
      coordinates: [
        [3, 3],
        [4, 4],
      ],
    });
  });

  it("draws a stored routed line instead of connecting the stops", () => {
    const collection = routesFeatureCollection([
      {
        points: [point("a", "a", [1, 1]), point("b", "b", [3, 3])],
        coordinates: [
          [1, 1, 100],
          [1.5, 2, 160],
          [3, 3, 120],
        ],
      },
    ]);

    expect(collection.features[0]?.geometry).toStrictEqual({
      type: "LineString",
      coordinates: [
        [1, 1],
        [1.5, 2],
        [3, 3],
      ],
    });
  });

  it("keeps a single stop marker when a route is too short for a line", () => {
    const collection = routesFeatureCollection([{ points: [point("a")] }, { points: [] }]);

    expect(collection.features).toStrictEqual([
      {
        type: "Feature",
        properties: { kind: "point", order: 1, name: "a" },
        geometry: { type: "Point", coordinates: [19, 49] },
      },
    ]);
  });
});
