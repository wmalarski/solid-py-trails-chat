import { describe, expect, it } from "vite-plus/test";

import { toRouteGeometry } from "./routing";

const line: [number, number, number][] = [
  [19.9, 49.2, 900],
  [19.95, 49.35, 1200],
  [20, 49.3, 1100],
];

describe("toRouteGeometry", () => {
  it("keeps the router's distance and ascent and derives the descent", () => {
    const geometry = toRouteGeometry({
      coordinates: line,
      distanceMeters: 1200,
      ascentMeters: 300,
    });

    expect(geometry).toMatchObject({
      distanceMeters: 1200,
      ascentMeters: 300,
      // 300 m gain over a net climb of 200 m leaves 100 m of descent.
      descentMeters: 100,
    });
    expect(geometry?.coordinates).toHaveLength(3);
  });

  it("falls back to the geometry when the router reports no totals", () => {
    const geometry = toRouteGeometry({
      coordinates: line,
      distanceMeters: null,
      ascentMeters: null,
    });

    expect(geometry?.distanceMeters).toBeGreaterThan(0);
    expect(geometry?.ascentMeters).toBe(300);
    expect(geometry?.descentMeters).toBe(100);
  });

  it("reports no elevation totals when the line has none", () => {
    const geometry = toRouteGeometry({
      coordinates: [
        [19.9, 49.2, null],
        [20, 49.3, null],
      ],
      distanceMeters: 1000,
      ascentMeters: 300,
    });

    expect(geometry).toMatchObject({
      distanceMeters: 1000,
      ascentMeters: null,
      descentMeters: null,
    });
  });

  it("adds surface sections from the router's way tags", () => {
    const geometry = toRouteGeometry({
      coordinates: line,
      distanceMeters: 1200,
      ascentMeters: 300,
      segments: [
        { lengthMeters: 400, wayTags: "highway=road surface=asphalt" },
        { lengthMeters: 800, wayTags: "highway=path surface=gravel" },
      ],
    });

    expect(geometry?.surfaces).toStrictEqual([
      { type: "asphalt", startMeters: 0, endMeters: 400 },
      { type: "natural", startMeters: 400, endMeters: 1200 },
    ]);
  });

  it("leaves surfaces empty when the router reports no way segments", () => {
    const geometry = toRouteGeometry({
      coordinates: line,
      distanceMeters: 1200,
      ascentMeters: 300,
    });

    expect(geometry?.surfaces).toStrictEqual([]);
  });

  it("rejects a line with fewer than two positions", () => {
    expect(
      toRouteGeometry({
        coordinates: [[19.9, 49.2, 900]],
        distanceMeters: 0,
        ascentMeters: 0,
      }),
    ).toBeNull();
  });
});
