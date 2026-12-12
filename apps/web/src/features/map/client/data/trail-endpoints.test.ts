import { describe, expect, it } from "vite-plus/test";

import type { TrailBbox, TrailFeature } from "~/features/map/trails";

import { trailEndpointCollection } from "./trail-endpoints";

const BOUNDS: TrailBbox = { west: 19, south: 49, east: 20, north: 50 };

const feature = (
  id: string | number | undefined,
  lines: [number, number][][],
  name = "route",
): TrailFeature => ({
  type: "Feature",
  id,
  properties: { name, network: "rwn", colour: "red" },
  geometry: { type: "MultiLineString", coordinates: lines },
});

const collection = (...features: TrailFeature[]) => ({
  type: "FeatureCollection" as const,
  features,
});

describe("trailEndpointCollection", () => {
  it("marks both ends of an open trail inside the viewport", () => {
    const endpoints = trailEndpointCollection(
      collection(
        feature("r1", [
          [
            [19.1, 49.1],
            [19.2, 49.2],
          ],
        ]),
      ),
      BOUNDS,
    );

    expect(endpoints.features.map((item) => item.geometry.coordinates)).toStrictEqual([
      [19.1, 49.1],
      [19.2, 49.2],
    ]);
  });

  it("joins clipped pieces that share a tile-edge endpoint", () => {
    const endpoints = trailEndpointCollection(
      collection(
        feature("r1", [
          [
            [19.1, 49.1],
            [19.2, 49.2],
          ],
          [
            [19.2, 49.2],
            [19.3, 49.3],
          ],
        ]),
      ),
      BOUNDS,
    );

    expect(endpoints.features.map((item) => item.geometry.coordinates)).toStrictEqual([
      [19.1, 49.1],
      [19.3, 49.3],
    ]);
  });

  it("joins clipped pieces whose boundary points differ by a few metres", () => {
    const endpoints = trailEndpointCollection(
      collection(
        feature("r1", [
          [
            [19.1, 49.1],
            [19.2, 49.2],
          ],
          [
            [19.20004, 49.20003],
            [19.3, 49.3],
          ],
        ]),
      ),
      BOUNDS,
    );

    expect(endpoints.features.map((item) => item.geometry.coordinates)).toStrictEqual([
      [19.1, 49.1],
      [19.3, 49.3],
    ]);
  });

  it("drops route ends outside the visible viewport", () => {
    const endpoints = trailEndpointCollection(
      collection(
        feature("r1", [
          [
            [19.1, 49.1],
            [20.1, 49.5],
          ],
        ]),
      ),
      BOUNDS,
    );

    expect(endpoints.features.map((item) => item.geometry.coordinates)).toStrictEqual([
      [19.1, 49.1],
    ]);
  });

  it("leaves a closed loop without endpoints", () => {
    const endpoints = trailEndpointCollection(
      collection(
        feature("r1", [
          [
            [19.1, 49.1],
            [19.2, 49.2],
          ],
          [
            [19.2, 49.2],
            [19.1, 49.1],
          ],
        ]),
      ),
      BOUNDS,
    );

    expect(endpoints.features).toStrictEqual([]);
  });

  it("treats a three-way junction as a node, not an end", () => {
    const endpoints = trailEndpointCollection(
      collection(
        feature("r1", [
          [
            [19.1, 49.1],
            [19.2, 49.2],
          ],
          [
            [19.2, 49.2],
            [19.3, 49.3],
          ],
          [
            [19.2, 49.2],
            [19.2, 49.4],
          ],
        ]),
      ),
      BOUNDS,
    );

    expect(endpoints.features.map((item) => item.geometry.coordinates)).toStrictEqual([
      [19.1, 49.1],
      [19.3, 49.3],
      [19.2, 49.4],
    ]);
  });

  it("carries trail properties and gives each marker a source-unique id", () => {
    const endpoints = trailEndpointCollection(
      collection(
        feature("r1", [
          [
            [19.1, 49.1],
            [19.2, 49.2],
          ],
        ]),
        feature("r2", [
          [
            [19.1, 49.1],
            [19.2, 49.2],
          ],
        ]),
      ),
      BOUNDS,
    );

    expect(endpoints.features).toHaveLength(4);
    expect(new Set(endpoints.features.map((item) => item.id)).size).toBe(4);
    expect(endpoints.features[0]?.properties).toStrictEqual({
      name: "route",
      network: "rwn",
      colour: "red",
    });
  });
});
