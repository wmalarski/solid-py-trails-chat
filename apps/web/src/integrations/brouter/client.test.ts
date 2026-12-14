import { describe, expect, it } from "vite-plus/test";

import { readBrouterRoute } from "./client";

const featureCollection = {
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      properties: { "track-length": "6421", "filtered ascend": "644" },
      geometry: {
        type: "LineString",
        coordinates: [
          [19.8955, 49.2517, 1156],
          [19.8955, 49.2518, 1155.5],
        ],
      },
    },
  ],
};

describe("readBrouterRoute", () => {
  it("reads the line, distances, and elevation", () => {
    expect(readBrouterRoute(featureCollection)).toStrictEqual({
      coordinates: [
        [19.8955, 49.2517, 1156],
        [19.8955, 49.2518, 1155.5],
      ],
      distanceMeters: 6421,
      ascentMeters: 644,
    });
  });

  it("treats a missing elevation as null", () => {
    const payload = structuredClone(featureCollection);
    payload.features[0].geometry.coordinates = [
      [19.8955, 49.2517],
      [19.8955, 49.2518, 1155.5],
    ];

    expect(readBrouterRoute(payload)?.coordinates[0]).toStrictEqual([19.8955, 49.2517, null]);
  });

  it("rejects an answer without a LineString", () => {
    expect(
      readBrouterRoute({
        type: "FeatureCollection",
        features: [
          {
            type: "Feature",
            properties: {},
            geometry: { type: "Point", coordinates: [19.9, 49.2] },
          },
        ],
      }),
    ).toBeNull();
    expect(readBrouterRoute({ error: "no route" })).toBeNull();
  });
});
