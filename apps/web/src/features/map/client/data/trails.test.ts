import { describe, expect, it } from "vite-plus/test";

import type { TrailCollection, TrailFeature } from "~/features/map/trails";
import { parseTrailCollection } from "~/features/map/worker/contract";

import { mergeTrailCollections, trailTilesForViewport } from "./trails";

type ViewportTile = ReturnType<typeof trailTilesForViewport>[number];

const tileContains = (tile: ViewportTile, longitude: number, latitude: number) =>
  longitude >= tile.bounds.west &&
  longitude <= tile.bounds.east &&
  latitude >= tile.bounds.south &&
  latitude <= tile.bounds.north;

const feature = (id: string | number | undefined, name = "route"): TrailFeature => ({
  type: "Feature",
  id,
  properties: { name },
  geometry: {
    type: "MultiLineString",
    coordinates: [
      [
        [19.86, 49.25],
        [19.87, 49.26],
      ],
    ],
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
});
