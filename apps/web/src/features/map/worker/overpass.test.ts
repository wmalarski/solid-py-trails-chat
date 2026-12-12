import { describe, expect, it } from "vite-plus/test";

import { overpassQuery, overpassToTrailCollection } from "./overpass";

describe("overpassQuery", () => {
  it("uses Overpass's south,west,north,east order", () => {
    expect(overpassQuery({ west: 19.85, south: 49.25, east: 19.92, north: 49.28 })).toContain(
      'relation["route"="hiking"](49.25000,19.85000,49.28000,19.92000)',
    );
  });
});

describe("overpassToTrailCollection", () => {
  it("converts relation members and standalone ways to MultiLineStrings", () => {
    const collection = overpassToTrailCollection({
      elements: [
        {
          type: "relation",
          id: 1_594_797,
          tags: {
            name: "Dolina Kościeliska",
            network: "rwn",
            colour: "black",
            osmc_symbol: "black:white:black_bar",
            distance: "1,3",
          },
          members: [
            {
              type: "way",
              role: "outer",
              geometry: [
                { lat: 49.25596, lon: 19.86786 },
                { lat: 49.25592, lon: 19.86794 },
              ],
            },
            { type: "way", role: "outer" },
            {
              type: "node",
              role: "guidepost",
              geometry: [{ lat: 49.25, lon: 19.86 }],
            },
          ],
        },
        {
          type: "way",
          id: 42,
          tags: { name: "Standalone path" },
          geometry: [
            { lat: 49.25, lon: 19.86 },
            { lat: 49.26, lon: 19.87 },
          ],
        },
        {
          type: "way",
          id: 43,
          tags: { name: "Too short" },
          geometry: [{ lat: 49.25, lon: 19.86 }],
        },
      ],
    });

    expect(collection.features).toHaveLength(2);
    expect(collection.features[0]).toMatchObject({
      id: "r1594797",
      properties: {
        name: "Dolina Kościeliska",
        network: "rwn",
        colour: "black",
        osmcSymbol: "black:white:black_bar",
        distanceKm: "1,3",
      },
      geometry: {
        type: "MultiLineString",
        coordinates: [
          [
            [19.86786, 49.25596],
            [19.86794, 49.25592],
          ],
        ],
      },
    });
    expect(collection.features[1]?.id).toBe("w42");
  });
});
