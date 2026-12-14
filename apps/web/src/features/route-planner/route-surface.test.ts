import { describe, expect, it } from "vite-plus/test";

import {
  buildRouteSurfaces,
  classifyRouteSurface,
  summarizeRouteSurfaces,
  surfaceAtDistance,
} from "./route-surface";

describe("classifyRouteSurface", () => {
  it("separates asphalt from other paved surfaces", () => {
    expect(classifyRouteSurface("highway=track surface=asphalt")).toBe("asphalt");
    expect(classifyRouteSurface("highway=path surface=paved")).toBe("paved");
    expect(classifyRouteSurface("highway=footway surface=paving_stones")).toBe("paved");
    expect(classifyRouteSurface("highway=service surface=concrete")).toBe("paved");
  });

  it("treats unpaved and path surfaces as natural terrain", () => {
    expect(classifyRouteSurface("highway=path surface=fine_gravel")).toBe("natural");
    expect(classifyRouteSurface("highway=track surface=ground")).toBe("natural");
    expect(classifyRouteSurface("highway=track tracktype=grade3")).toBe("natural");
    expect(classifyRouteSurface("highway=path")).toBe("natural");
  });

  it("infers common highway classes when surface is missing", () => {
    expect(classifyRouteSurface("highway=residential")).toBe("paved");
    expect(classifyRouteSurface("highway=track tracktype=grade1")).toBe("paved");
    expect(classifyRouteSurface("highway=steps")).toBe("natural");
  });

  it("returns unknown when the tags carry no usable surface clue", () => {
    expect(classifyRouteSurface("")).toBe("unknown");
    expect(classifyRouteSurface("access=permit")).toBe("unknown");
    expect(classifyRouteSurface("surface=unknown")).toBe("unknown");
  });
});

describe("buildRouteSurfaces", () => {
  it("turns way segment lengths into ordered distance ranges", () => {
    expect(
      buildRouteSurfaces(
        [
          { lengthMeters: 300, wayTags: "highway=road surface=asphalt" },
          { lengthMeters: 200, wayTags: "highway=path surface=gravel" },
          { lengthMeters: 500, wayTags: "highway=track surface=asphalt" },
        ],
        1000,
      ),
    ).toStrictEqual([
      { type: "asphalt", startMeters: 0, endMeters: 300 },
      { type: "natural", startMeters: 300, endMeters: 500 },
      { type: "asphalt", startMeters: 500, endMeters: 1000 },
    ]);
  });

  it("merges adjacent segments of the same terrain type", () => {
    expect(
      buildRouteSurfaces(
        [
          { lengthMeters: 200, wayTags: "highway=path" },
          { lengthMeters: 300, wayTags: "highway=track surface=gravel" },
        ],
        500,
      ),
    ).toStrictEqual([{ type: "natural", startMeters: 0, endMeters: 500 }]);
  });

  it("scales segment lengths to the router's total distance", () => {
    expect(
      buildRouteSurfaces(
        [
          { lengthMeters: 100, wayTags: "highway=residential surface=asphalt" },
          { lengthMeters: 100, wayTags: "highway=track surface=gravel" },
        ],
        1000,
      ),
    ).toStrictEqual([
      { type: "asphalt", startMeters: 0, endMeters: 500 },
      { type: "natural", startMeters: 500, endMeters: 1000 },
    ]);
  });

  it("ignores unusable segments and returns nothing without distance", () => {
    expect(buildRouteSurfaces([], 1000)).toStrictEqual([]);
    expect(buildRouteSurfaces([{ lengthMeters: 100, wayTags: "highway=path" }], 0)).toStrictEqual(
      [],
    );
    expect(
      buildRouteSurfaces(
        [
          { lengthMeters: 0, wayTags: "highway=road surface=asphalt" },
          { lengthMeters: Number.NaN, wayTags: "highway=path" },
          { lengthMeters: 50, wayTags: "highway=path" },
        ],
        500,
      ),
    ).toStrictEqual([{ type: "natural", startMeters: 0, endMeters: 500 }]);
  });
});

describe("surfaceAtDistance", () => {
  const sections = [
    { type: "asphalt" as const, startMeters: 0, endMeters: 100 },
    { type: "paved" as const, startMeters: 100, endMeters: 200 },
    { type: "natural" as const, startMeters: 200, endMeters: 300 },
  ];

  it("finds the section covering a distance and clamps to the ends", () => {
    expect(surfaceAtDistance(sections, -10)?.type).toBe("asphalt");
    expect(surfaceAtDistance(sections, 50)?.type).toBe("asphalt");
    expect(surfaceAtDistance(sections, 150)?.type).toBe("paved");
    expect(surfaceAtDistance(sections, 250)?.type).toBe("natural");
    expect(surfaceAtDistance(sections, 999)?.type).toBe("natural");
  });

  it("returns null for empty input or non-finite distances", () => {
    expect(surfaceAtDistance([], 50)).toBeNull();
    expect(surfaceAtDistance(sections, Number.NaN)).toBeNull();
  });
});

describe("summarizeRouteSurfaces", () => {
  it("totals each terrain type in display order", () => {
    expect(
      summarizeRouteSurfaces([
        { type: "natural", startMeters: 0, endMeters: 600 },
        { type: "asphalt", startMeters: 600, endMeters: 800 },
        { type: "paved", startMeters: 800, endMeters: 1000 },
        { type: "natural", startMeters: 1000, endMeters: 1400 },
      ]),
    ).toStrictEqual([
      { type: "asphalt", lengthMeters: 200, share: 200 / 1400 },
      { type: "paved", lengthMeters: 200, share: 200 / 1400 },
      { type: "natural", lengthMeters: 1000, share: 1000 / 1400 },
    ]);
  });

  it("returns no entries for empty sections", () => {
    expect(summarizeRouteSurfaces([])).toStrictEqual([]);
  });
});
