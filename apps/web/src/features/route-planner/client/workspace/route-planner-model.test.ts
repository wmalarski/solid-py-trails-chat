import { describe, expect, it } from "vite-plus/test";

import type { RoutePoint } from "./route-planner-model";
import {
  addRoutePoint,
  formatRouteCoordinate,
  formatRouteDistance,
  formatRouteElevation,
  moveRoutePoint,
  removeRoutePoint,
  reverseRoutePoints,
  sampleRouteProfile,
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

  it("prepends new points when asked for the start", () => {
    const points = addRoutePoint([point("a")], point("b"), "start");

    expect(points.map((entry) => entry.id)).toStrictEqual(["b", "a"]);
  });

  it("does not add the same underlying point twice at either end", () => {
    const points = addRoutePoint([point("a", "shared")], point("b", "shared"));

    expect(points.map((entry) => entry.id)).toStrictEqual(["a"]);
    expect(
      addRoutePoint([point("a", "shared")], point("b", "shared"), "start").map((entry) => entry.id),
    ).toStrictEqual(["a"]);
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

describe("route summary formatting", () => {
  it("uses metres below a kilometre and one decimal above it", () => {
    expect(formatRouteDistance(850)).toBe("850 m");
    expect(formatRouteDistance(6421)).toBe("6.4 km");
    expect(formatRouteDistance(10_000)).toBe("10.0 km");
  });

  it("rounds elevation and shows an em dash when the router has no totals", () => {
    expect(formatRouteElevation(643.6)).toBe("644 m");
    expect(formatRouteElevation(null)).toBe("—");
  });
});

describe("sampleRouteProfile", () => {
  it("keeps short profiles unchanged", () => {
    const profile = [
      { distanceMeters: 0, elevationMeters: 900 },
      { distanceMeters: 1000, elevationMeters: 1000 },
    ];

    expect(sampleRouteProfile(profile, 10)).toStrictEqual(profile);
  });

  it("bounds a long profile and keeps the last point", () => {
    const profile = Array.from({ length: 100 }, (_, index) => ({
      distanceMeters: index * 100,
      elevationMeters: 900 + index,
    }));
    const sampled = sampleRouteProfile(profile, 10);

    expect(sampled).toHaveLength(10);
    expect(sampled.at(-1)).toStrictEqual(profile.at(-1));
  });
});
