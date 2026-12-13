import { describe, expect, it } from "vite-plus/test";

import type { RoutePoint } from "./route-planner-model";
import {
  addRoutePoint,
  formatRouteCoordinate,
  moveRoutePoint,
  removeRoutePoint,
  reverseRoutePoints,
} from "./route-planner-model";

const point = (id: string, key = id): RoutePoint => ({
  id,
  key,
  name: id,
  detail: null,
  kind: "custom",
  coordinates: [19, 49],
});

describe("addRoutePoint", () => {
  it("appends new points", () => {
    const points = addRoutePoint([point("a")], point("b"));

    expect(points.map((entry) => entry.id)).toStrictEqual(["a", "b"]);
  });

  it("does not add the same underlying point twice", () => {
    const points = addRoutePoint([point("a", "shared")], point("b", "shared"));

    expect(points.map((entry) => entry.id)).toStrictEqual(["a"]);
  });
});

describe("moveRoutePoint", () => {
  it("moves a point to the requested index", () => {
    const points = moveRoutePoint([point("a"), point("b"), point("c")], 0, 2);

    expect(points.map((entry) => entry.id)).toStrictEqual(["b", "c", "a"]);
  });

  it("ignores out-of-range moves", () => {
    const original = [point("a"), point("b")];

    expect(moveRoutePoint(original, 0, -1).map((entry) => entry.id)).toStrictEqual(["a", "b"]);
    expect(moveRoutePoint(original, 2, 0).map((entry) => entry.id)).toStrictEqual(["a", "b"]);
  });
});

describe("removeRoutePoint and reverseRoutePoints", () => {
  it("removes by instance id", () => {
    const points = removeRoutePoint([point("a"), point("b")], "a");

    expect(points.map((entry) => entry.id)).toStrictEqual(["b"]);
  });

  it("reverses the order without mutating the input", () => {
    const original = [point("a"), point("b"), point("c")];
    const reversed = reverseRoutePoints(original);

    expect(reversed.map((entry) => entry.id)).toStrictEqual(["c", "b", "a"]);
    expect(original.map((entry) => entry.id)).toStrictEqual(["a", "b", "c"]);
  });
});

describe("formatRouteCoordinate", () => {
  it("formats latitude and longitude with hemispheres", () => {
    expect(formatRouteCoordinate([19.885, 49.265])).toBe("49.26500° N, 19.88500° E");
    expect(formatRouteCoordinate([-70.5, -33.25])).toBe("33.25000° S, 70.50000° W");
  });
});
