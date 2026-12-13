import { describe, expect, it } from "vite-plus/test";

import type { RoutePoint } from "~/features/route-planner/client/workspace/route-planner-model";

import { routeFeatureCollection, routeLinesFeatureCollection } from "./trail-map-route-geojson";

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

describe("routeLinesFeatureCollection", () => {
  it("draws one line per route and no stop markers", () => {
    const collection = routeLinesFeatureCollection([
      [point("a", "a", [1, 1]), point("b", "b", [2, 2])],
      [point("c", "c", [3, 3]), point("d", "d", [4, 4])],
    ]);

    expect(collection.features.map((feature) => feature.properties)).toStrictEqual([
      { kind: "line" },
      { kind: "line" },
    ]);
    expect(collection.features[1]?.geometry).toStrictEqual({
      type: "LineString",
      coordinates: [
        [3, 3],
        [4, 4],
      ],
    });
  });

  it("skips routes with fewer than two points", () => {
    const collection = routeLinesFeatureCollection([[point("a")], []]);

    expect(collection.features).toStrictEqual([]);
  });
});
