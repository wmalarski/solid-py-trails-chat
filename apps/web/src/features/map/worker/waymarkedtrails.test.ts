import { HttpResponse } from "msw";
import { http } from "msw/http";
import { describe, expect, it } from "vite-plus/test";

import { server } from "~/test/server";

import {
  fetchTrailCollection,
  mercatorBbox,
  routeColour,
  routeNetwork,
  toTrailCollection,
} from "./waymarkedtrails";

const TRAILS_BBOX = { west: 19.85, south: 49.25, east: 19.92, north: 49.28 };

describe("mercatorBbox", () => {
  it("projects WGS84 degrees into EPSG:3857 metres", () => {
    const projected = mercatorBbox(TRAILS_BBOX);

    expect(projected.west).toBeCloseTo(2_209_691.89, 1);
    expect(projected.south).toBeCloseTo(6_317_388.12, 1);
    expect(projected.east).toBeCloseTo(2_217_484.26, 1);
    expect(projected.north).toBeCloseTo(6_322_505.77, 1);
  });

  it("maps the projection limits onto the square extent", () => {
    const projected = mercatorBbox({ west: -180, south: 0, east: 180, north: 85.05112878 });

    expect(projected.west).toBeCloseTo(-20_037_508.34, 0);
    expect(projected.east).toBeCloseTo(20_037_508.34, 0);
    expect(projected.south).toBeCloseTo(0, 6);
    expect(projected.north).toBeCloseTo(20_037_508.34, 0);
  });
});

describe("routeNetwork", () => {
  it("maps the API route levels onto OSM network tags", () => {
    expect(routeNetwork("INT")).toBe("iwn");
    expect(routeNetwork("NAT")).toBe("nwn");
    expect(routeNetwork("REG")).toBe("rwn");
    expect(routeNetwork("LOC")).toBe("lwn");
  });

  it("returns null for missing or unknown levels", () => {
    expect(routeNetwork(undefined)).toBeNull();
    expect(routeNetwork("PISTE")).toBeNull();
  });
});

describe("routeColour", () => {
  it("reads the stripe colour of an osmc symbol", () => {
    expect(routeColour("osmc_REG_white_black-bar")).toBe("black");
    expect(routeColour("osmc_REG_white_red-bar")).toBe("red");
    expect(routeColour("osmc_NAT_white_red-bar")).toBe("red");
  });

  it("falls back to the field colour when the stripe is white", () => {
    expect(routeColour("osmc_LOC_blue_white-lower")).toBe("blue");
    expect(routeColour("osmc_NAT_blue_yellow-shell_modern")).toBe("blue");
    expect(routeColour("osmc_LOC_red_white-bar_003400340038_black")).toBe("red");
  });

  it("finds the colour wherever it sits in the token list", () => {
    expect(routeColour("osmc_LOC_white_backslash_green")).toBe("green");
    expect(routeColour("osmc_INT_blue_00450038_yellow")).toBe("blue");
  });

  it("reads the kct and ctb vocabularies", () => {
    expect(routeColour("kct_REG_green-major")).toBe("green");
    expect(routeColour("kct_NAT_red-peak")).toBe("red");
    expect(routeColour("ctb_LOC_yellow_00440056")).toBe("yellow");
    expect(routeColour("ctb_LOC_purple_005a004d004d")).toBe("purple");
  });

  it("normalizes grey to the client's gray spelling", () => {
    expect(routeColour("osmc_LOC_white_grey-bar")).toBe("gray");
  });

  it("returns null for ref badges and white-on-white symbols", () => {
    expect(routeColour("ref_INT_0056004d")).toBeNull();
    expect(routeColour("ref_LOC_0073006b007200610074")).toBeNull();
    expect(routeColour("osmc_LOC_white_white-bar")).toBeNull();
    expect(routeColour(undefined)).toBeNull();
  });
});

describe("toTrailCollection", () => {
  it("joins route metadata with reprojected segment geometry", () => {
    const projected = mercatorBbox(TRAILS_BBOX);

    const collection = toTrailCollection(
      [
        {
          id: 1_594_797,
          name: "Dolina Kościeliska",
          group: "REG",
          symbol_id: "osmc_REG_white_black-bar",
        },
      ],
      [
        {
          id: 1_594_797,
          geometry: {
            type: "LineString",
            coordinates: [
              [projected.west, projected.south],
              [projected.east, projected.north],
            ],
          },
        },
      ],
    );

    expect(collection).toStrictEqual({
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          id: "r1594797",
          properties: {
            name: "Dolina Kościeliska",
            network: "rwn",
            colour: "black",
            osmcSymbol: null,
            distanceKm: null,
          },
          geometry: {
            type: "MultiLineString",
            coordinates: [
              [
                [19.85, 49.25],
                [19.92, 49.28],
              ],
            ],
          },
        },
      ],
    });
  });

  it("keeps MultiLineString parts and drops lines shorter than two positions", () => {
    const collection = toTrailCollection(
      [],
      [
        {
          id: 7,
          geometry: {
            type: "MultiLineString",
            coordinates: [
              [
                [2_209_691.89, 6_317_388.12],
                [2_210_000, 6_318_000],
              ],
              [[2_210_000, 6_318_000]],
            ],
          },
        },
      ],
    );

    expect(collection.features).toHaveLength(1);
    expect(collection.features[0]?.geometry.coordinates).toHaveLength(1);
    expect(collection.features[0]?.properties).toStrictEqual({
      name: null,
      network: null,
      colour: null,
      osmcSymbol: null,
      distanceKm: null,
    });
  });

  it("falls back to the route ref when it has no name", () => {
    const collection = toTrailCollection(
      [{ id: 3, ref: "0854", group: "LOC", symbol_id: "kct_NAT_red-major" }],
      [
        {
          id: 3,
          geometry: {
            type: "LineString",
            coordinates: [
              [2_209_691.89, 6_317_388.12],
              [2_210_000, 6_318_000],
            ],
          },
        },
      ],
    );

    expect(collection.features[0]?.properties).toMatchObject({
      name: "0854",
      network: "lwn",
      colour: "red",
    });
  });

  it("skips segments without an id, geometry, or drawable line", () => {
    const collection = toTrailCollection(
      [],
      [
        {
          geometry: {
            type: "LineString",
            coordinates: [
              [0, 0],
              [1, 1],
            ],
          },
        },
        { id: 8 },
        { id: 9, geometry: { type: "LineString", coordinates: [[0, 0]] } },
      ],
    );

    expect(collection).toStrictEqual({ type: "FeatureCollection", features: [] });
  });
});

describe("fetchTrailCollection", () => {
  const byAreaHandler = (results: unknown[]) =>
    http.get("https://hiking.waymarkedtrails.org/api/v1/list/by_area", () =>
      HttpResponse.json({ results }),
    );

  it("sends the bbox in EPSG:3857 metres and caps the route list", async () => {
    let bboxParam: string | null = null;
    let limitParam: string | null = null;

    server.use(
      http.get("https://hiking.waymarkedtrails.org/api/v1/list/by_area", ({ request }) => {
        const url = new URL(request.url);
        bboxParam = url.searchParams.get("bbox");
        limitParam = url.searchParams.get("limit");
        return HttpResponse.json({ results: [] });
      }),
    );

    const collection = await fetchTrailCollection(TRAILS_BBOX);

    expect(collection).toStrictEqual({ type: "FeatureCollection", features: [] });
    expect(bboxParam).toBe("2209691.89,6317388.12,2217484.26,6322505.77");
    expect(limitParam).toBe("100");
  });

  it("skips the segments call when the area has no routes", async () => {
    let segmentsCalled = false;

    server.use(
      byAreaHandler([]),
      http.get("https://hiking.waymarkedtrails.org/api/v1/list/segments", () => {
        segmentsCalled = true;
        return HttpResponse.json({ features: [] });
      }),
    );

    const collection = await fetchTrailCollection(TRAILS_BBOX);

    expect(segmentsCalled).toBe(false);
    expect(collection.features).toStrictEqual([]);
  });

  it("passes the listed relation ids to the segments call", async () => {
    let relationsParam: string | null = null;

    server.use(
      byAreaHandler([
        { id: 11, name: "Route A", group: "LOC", symbol_id: "osmc_LOC_blue_white-lower" },
        { id: 22, name: "Route B", group: "NAT" },
      ]),
      http.get("https://hiking.waymarkedtrails.org/api/v1/list/segments", ({ request }) => {
        relationsParam = new URL(request.url).searchParams.get("relations");
        return HttpResponse.json({
          features: [
            {
              id: 11,
              geometry: {
                type: "LineString",
                coordinates: [
                  [2_209_691.89, 6_317_388.12],
                  [2_217_484.26, 6_322_505.77],
                ],
              },
            },
          ],
        });
      }),
    );

    const collection = await fetchTrailCollection(TRAILS_BBOX);

    expect(relationsParam).toBe("11,22");
    expect(collection.features).toHaveLength(1);
    expect(collection.features[0]?.properties).toMatchObject({ name: "Route A", colour: "blue" });
  });

  it("throws when the upstream answers with an error payload", async () => {
    server.use(
      http.get("https://hiking.waymarkedtrails.org/api/v1/list/by_area", () =>
        HttpResponse.json({ error: "database offline" }, { status: 500 }),
      ),
    );

    await expect(fetchTrailCollection(TRAILS_BBOX)).rejects.toThrow(
      "Waymarked Trails request failed (500).",
    );
  });

  it("throws when the upstream returns HTML with status 200", async () => {
    server.use(
      http.get(
        "https://hiking.waymarkedtrails.org/api/v1/list/by_area",
        () =>
          new HttpResponse("<html>maintenance</html>", {
            headers: { "content-type": "text/html" },
          }),
      ),
    );

    await expect(fetchTrailCollection(TRAILS_BBOX)).rejects.toThrow(
      "Waymarked Trails returned an unexpected text/html response.",
    );
  });

  it("honors a custom endpoint", async () => {
    let called = false;

    server.use(
      http.get("https://trails.internal/api/v1/list/by_area", () => {
        called = true;
        return HttpResponse.json({ results: [] });
      }),
    );

    await fetchTrailCollection(TRAILS_BBOX, "https://trails.internal");

    expect(called).toBe(true);
  });
});
