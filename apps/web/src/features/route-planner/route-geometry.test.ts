import { describe, expect, it } from "vite-plus/test";

import {
  coordinateDistanceMeters,
  createRoutePositionLocator,
  cumulativeDistances,
  elevationAtDistance,
  elevationProfile,
  elevationStats,
  lineDistanceMeters,
  simplifyRoutePositions,
} from "./route-geometry";

const ZAKOPANE: [number, number, number] = [19.9496, 49.2992, 833];
const GUBALOWKA: [number, number, number] = [19.9386, 49.3098, 890];

describe("coordinateDistanceMeters", () => {
  it("measures a known short distance", () => {
    const distance = coordinateDistanceMeters(ZAKOPANE, GUBALOWKA);

    // ~1.4 km between the two points; allow for the spherical model.
    expect(distance).toBeGreaterThan(1300);
    expect(distance).toBeLessThan(1500);
  });

  it("is zero for the same position", () => {
    expect(coordinateDistanceMeters(ZAKOPANE, ZAKOPANE)).toBe(0);
  });
});

describe("elevationProfile", () => {
  it("returns cumulative distances and skips positions without elevation", () => {
    const profile = elevationProfile([
      [19.9, 49.2, 900],
      [19.95, 49.2, null],
      [20, 49.2, 1000],
    ]);

    expect(profile.map((point) => point.elevationMeters)).toStrictEqual([900, 1000]);
    expect(profile[0]?.distanceMeters).toBe(0);
    expect(profile[1]?.distanceMeters).toBeGreaterThan(3000);
  });

  it("scales the distance axis to the router's total", () => {
    const profile = elevationProfile(
      [
        [19.9, 49.2, 900],
        [19.95, 49.2, 950],
        [20, 49.2, 1000],
      ],
      10_000,
    );

    expect(profile.at(-1)?.distanceMeters).toBeCloseTo(10_000, 5);
  });
});

describe("elevationAtDistance", () => {
  const profile = [
    { distanceMeters: 0, elevationMeters: 900 },
    { distanceMeters: 1000, elevationMeters: 1000 },
    { distanceMeters: 2000, elevationMeters: 950 },
  ];

  it("interpolates between profile points", () => {
    expect(elevationAtDistance(profile, 500)).toBe(950);
    expect(elevationAtDistance(profile, 1500)).toBe(975);
  });

  it("clamps to the profile ends and handles empty or invalid input", () => {
    expect(elevationAtDistance(profile, -100)).toBe(900);
    expect(elevationAtDistance(profile, 3000)).toBe(950);
    expect(elevationAtDistance([], 500)).toBeNull();
    expect(elevationAtDistance(profile, Number.NaN)).toBeNull();
  });
});

describe("createRoutePositionLocator", () => {
  const line: [number, number, number][] = [
    [19.9, 49.2, 900],
    [19.95, 49.2, 1000],
    [20, 49.2, 1100],
  ];

  it("interpolates coordinates and elevation along the line", () => {
    const locate = createRoutePositionLocator(line);
    const midpoint = locate(lineDistanceMeters(line) / 2);

    expect(midpoint?.[0]).toBeCloseTo(19.95, 5);
    expect(midpoint?.[1]).toBeCloseTo(49.2, 5);
    expect(midpoint?.[2]).toBeCloseTo(1000, 5);
  });

  it("clamps to the ends and follows the router's total distance scale", () => {
    const locate = createRoutePositionLocator(line, 10_000);

    expect(locate(-50)?.[0]).toBeCloseTo(19.9, 5);
    expect(locate(20_000)?.[0]).toBeCloseTo(20, 5);
    expect(locate(5000)?.[0]).toBeCloseTo(19.95, 5);
  });

  it("handles empty lines, single points, and missing elevations", () => {
    expect(createRoutePositionLocator([])(100)).toBeNull();
    expect(createRoutePositionLocator([[19.9, 49.2, null]])(100)).toStrictEqual([19.9, 49.2, null]);

    const locate = createRoutePositionLocator(
      [
        [19.9, 49.2, null],
        [20, 49.2, 1000],
      ],
      1000,
    );

    expect(locate(Number.NaN)).toBeNull();
    expect(locate(500)?.[2]).toBe(1000);
  });
});

describe("elevationStats", () => {
  it("counts climbs and descents and reports the elevation range", () => {
    const stats = elevationStats([
      [19.9, 49.2, 900],
      [19.91, 49.2, 1200],
      [19.92, 49.2, 1000],
      [19.93, 49.2, 1400],
    ]);

    expect(stats).toMatchObject({
      ascentMeters: 700,
      descentMeters: 200,
      minElevationMeters: 900,
      maxElevationMeters: 1400,
    });
  });

  it("ignores noise smaller than the hysteresis", () => {
    const stats = elevationStats([
      [19.9, 49.2, 1000],
      [19.91, 49.2, 1001],
      [19.92, 49.2, 999],
      [19.93, 49.2, 1000],
    ]);

    expect(stats?.ascentMeters).toBe(0);
    expect(stats?.descentMeters).toBe(0);
  });

  it("returns null when the line has no elevation", () => {
    expect(
      elevationStats([
        [19.9, 49.2, null],
        [20, 49.2, null],
      ]),
    ).toBeNull();
  });
});

describe("lineDistanceMeters", () => {
  it("sums every leg", () => {
    const line: [number, number, number][] = [
      [19.9, 49.2, 900],
      [19.95, 49.2, 900],
      [20, 49.2, 900],
    ];

    expect(cumulativeDistances(line)).toStrictEqual([
      0,
      coordinateDistanceMeters(line[0], line[1]),
      coordinateDistanceMeters(line[0], line[1]) + coordinateDistanceMeters(line[1], line[2]),
    ]);
    expect(lineDistanceMeters(line)).toBeGreaterThan(7000);
    expect(lineDistanceMeters(line)).toBeLessThan(7500);
  });
});

describe("simplifyRoutePositions", () => {
  it("removes collinear interior points and keeps the ends", () => {
    const line: [number, number, number][] = [
      [19.9, 49.2, 900],
      [19.95, 49.2, 920],
      [20, 49.2, 900],
    ];

    expect(simplifyRoutePositions(line)).toStrictEqual([
      [19.9, 49.2, 900],
      [20, 49.2, 900],
    ]);
  });

  it("keeps a point that carries the shape", () => {
    const line: [number, number, number][] = [
      [19.9, 49.2, 900],
      [19.95, 49.4, 920],
      [20, 49.2, 900],
    ];

    expect(simplifyRoutePositions(line)).toHaveLength(3);
  });

  it("raises the tolerance until the line fits the position budget", () => {
    const zigzag: [number, number, number][] = Array.from({ length: 101 }, (_, index) => [
      19.9 + index * 0.001,
      49.2 + 0.002 * Math.cos(index),
      900 + index,
    ]);

    const simplified = simplifyRoutePositions(zigzag, 0.5, 10);

    expect(simplified.length).toBeLessThanOrEqual(10);
    expect(simplified[0]).toStrictEqual(zigzag[0]);
    expect(simplified.at(-1)).toStrictEqual(zigzag.at(-1));
  });
});
