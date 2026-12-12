import { describe, expect, it } from "vite-plus/test";

import type { TrailCollection, TrailFeature } from "~/features/map/trails";
import { parseTrailCollection } from "~/features/map/worker/contract";

import { mergeTrailCollections, offsetTrailCollection, trailTilesForViewport } from "./trails";

type ViewportTile = ReturnType<typeof trailTilesForViewport>[number];

const tileContains = (tile: ViewportTile, longitude: number, latitude: number) =>
  longitude >= tile.bounds.west &&
  longitude <= tile.bounds.east &&
  latitude >= tile.bounds.south &&
  latitude <= tile.bounds.north;

const feature = (
  id: string | number | undefined,
  name = "route",
  line: [number, number][] = [
    [19.86, 49.25],
    [19.87, 49.26],
  ],
): TrailFeature => ({
  type: "Feature",
  id,
  properties: { name },
  geometry: {
    type: "MultiLineString",
    coordinates: [line],
  },
});

const collection = (...features: TrailFeature[]): TrailCollection => ({
  type: "FeatureCollection",
  features,
});

describe("trailTilesForViewport", () => {
  it("covers the padded viewport with unique tiles", () => {
    const bounds = { west: 19.85, south: 49.25, east: 19.92, north: 49.28 };
    const tiles = trailTilesForViewport(bounds, 12.2);

    expect(tiles.length).toBeGreaterThan(0);
    expect(tiles.length).toBeLessThanOrEqual(24);
    expect(new Set(tiles.map((tile) => tile.key)).size).toBe(tiles.length);

    for (const tile of tiles) {
      expect(tile.bounds.west).toBeLessThan(tile.bounds.east);
      expect(tile.bounds.south).toBeLessThan(tile.bounds.north);
    }

    const corners: [number, number][] = [
      [19.85, 49.25],
      [19.92, 49.25],
      [19.85, 49.28],
      [19.92, 49.28],
    ];

    for (const [longitude, latitude] of corners) {
      expect(tiles.some((tile) => tileContains(tile, longitude, latitude))).toBe(true);
    }
  });

  it("returns no tiles for a world view instead of fanning out", () => {
    expect(
      trailTilesForViewport({ west: -180, south: -85, east: 180, north: 85 }, 2),
    ).toStrictEqual([]);
  });
});

describe("parseTrailCollection", () => {
  it("accepts the collection shape the gateway sends", () => {
    expect(parseTrailCollection(collection(feature("r1", "first")))).not.toBeNull();
  });

  it("rejects features with an empty line or a missing geometry", () => {
    expect(
      parseTrailCollection({
        type: "FeatureCollection",
        features: [
          {
            type: "Feature",
            properties: { name: "broken" },
            geometry: { type: "MultiLineString", coordinates: [[]] },
          },
        ],
      }),
    ).toBeNull();

    expect(parseTrailCollection({ type: "FeatureCollection", features: [{}] })).toBeNull();
  });
});

describe("mergeTrailCollections", () => {
  it("deduplicates features by OSM id across adjacent tiles", () => {
    const merged = mergeTrailCollections([
      collection(feature("r1", "first"), feature("w2", "second")),
      collection(feature("r1", "first"), feature("w3", "third")),
    ]);

    expect(merged.features.map((item) => item.id)).toStrictEqual(["r1", "w2", "w3"]);
  });

  it("falls back to the name and first point when an id is missing", () => {
    const merged = mergeTrailCollections([
      collection(feature(undefined, "same")),
      collection(feature(undefined, "same")),
      collection(feature(undefined, "different")),
    ]);

    expect(merged.features).toHaveLength(2);
  });

  it("joins the clipped pieces each tile returned for one route", () => {
    const merged = mergeTrailCollections([
      collection(
        feature("r1", "long route", [
          [19.86, 49.25],
          [19.87, 49.26],
        ]),
      ),
      collection(
        feature("r1", "long route", [
          [19.87, 49.26],
          [19.88, 49.27],
        ]),
      ),
    ]);

    expect(merged.features).toHaveLength(1);
    expect(merged.features[0]?.geometry.coordinates).toStrictEqual([
      [
        [19.86, 49.25],
        [19.87, 49.26],
      ],
      [
        [19.87, 49.26],
        [19.88, 49.27],
      ],
    ]);
  });

  it("keeps a single copy of a line shared by overlapping tiles", () => {
    const shared: [number, number][] = [
      [19.86, 49.25],
      [19.87, 49.26],
    ];
    const merged = mergeTrailCollections([
      collection(feature("r1", "route", shared)),
      collection(feature("r1", "route", shared)),
    ]);

    expect(merged.features[0]?.geometry.coordinates).toStrictEqual([shared]);
  });

  it("merges cached and fetched tiles the same way in either order", () => {
    const cached = collection(
      feature("r1", "route", [
        [19.86, 49.25],
        [19.87, 49.26],
      ]),
    );
    const fetched = collection(
      feature("r1", "route", [
        [19.87, 49.26],
        [19.88, 49.27],
      ]),
    );

    expect(mergeTrailCollections([cached, fetched])).toStrictEqual(
      mergeTrailCollections([fetched, cached]),
    );
  });
});

describe("offsetTrailCollection", () => {
  it("keeps an unshared trail on the centre line", () => {
    const display = offsetTrailCollection(collection(feature("r1", "alone")));

    expect(display.features).toHaveLength(1);
    expect(display.features[0]?.properties.laneOffset).toBe(0);
    expect(display.features[0]?.geometry).toStrictEqual({
      type: "LineString",
      coordinates: [
        [19.86, 49.25],
        [19.87, 49.26],
      ],
    });
  });

  it("splits a route so only its shared run moves into a lane", () => {
    const display = offsetTrailCollection(
      collection(
        feature("r1", "long", [
          [0, 0],
          [1, 0],
          [2, 0],
        ]),
        feature("r2", "short", [
          [1, 0],
          [2, 0],
        ]),
      ),
    );

    const first = display.features.filter((item) => item.id === "r1");
    const second = display.features.filter((item) => item.id === "r2");

    expect(first.map((item) => item.properties.laneOffset)).toStrictEqual([0, -0.5]);
    expect(first[0]?.geometry.coordinates).toStrictEqual([
      [0, 0],
      [1, 0],
    ]);
    expect(first[1]?.geometry.coordinates).toStrictEqual([
      [1, 0],
      [2, 0],
    ]);
    expect(second).toHaveLength(1);
    expect(second[0]?.properties.laneOffset).toBe(0.5);
  });

  it("keeps lanes on one physical side when a route is mapped in reverse", () => {
    const display = offsetTrailCollection(
      collection(
        feature("r1", "forward", [
          [1, 0],
          [2, 0],
        ]),
        feature("r2", "reverse", [
          [2, 0],
          [1, 0],
        ]),
      ),
    );

    // The second route walks against the canonical direction, so its local
    // offset is negated: both features end up on opposite physical sides.
    expect(display.features.map((item) => item.properties.laneOffset)).toStrictEqual([-0.5, -0.5]);
  });

  it("keeps a shared lane through a winding path", () => {
    const path: [number, number][] = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ];
    const display = offsetTrailCollection(
      collection(feature("r1", "one", path), feature("r2", "two", path)),
    );

    // Compass-style canonical ordering flips on the westward segment; the
    // reference direction does not, so neither route is split.
    expect(display.features).toHaveLength(2);
    expect(display.features.map((item) => item.properties.laneOffset)).toStrictEqual([-0.5, 0.5]);
  });

  it("centres three routes that share the same path", () => {
    const shared: [number, number][] = [
      [1, 0],
      [2, 0],
    ];
    const display = offsetTrailCollection(
      collection(
        feature("r1", "one", shared),
        feature("r2", "two", shared),
        feature("r3", "three", shared),
      ),
    );

    expect(display.features.map((item) => item.properties.laneOffset)).toStrictEqual([-1, 0, 1]);
  });
});
