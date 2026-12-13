import { describe, expect, it } from "vite-plus/test";

import { INITIAL_CENTER, INITIAL_ZOOM } from "~/features/map/client/maplibre/trail-map-model";

import { parseMapView, withMapView } from "./trail-map-url";

describe("parseMapView", () => {
  it("reads position and zoom from the search string", () => {
    expect(parseMapView("?lat=49.265&lng=19.885&zoom=12.2")).toStrictEqual({
      center: [19.885, 49.265],
      zoom: 12.2,
    });
  });

  it("accepts a search string without the leading question mark", () => {
    expect(parseMapView("lat=-33.9&lng=151.2&zoom=9")).toStrictEqual({
      center: [151.2, -33.9],
      zoom: 9,
    });
  });

  it("falls back to the default view when the params are absent", () => {
    expect(parseMapView("")).toStrictEqual({ center: INITIAL_CENTER, zoom: INITIAL_ZOOM });
  });

  it("falls back per value when a param is unparsable", () => {
    expect(parseMapView("?lat=49.2&lng=north&zoom=fast")).toStrictEqual({
      center: INITIAL_CENTER,
      zoom: INITIAL_ZOOM,
    });
  });

  it("needs both coordinates for a position", () => {
    expect(parseMapView("?lat=49.2&zoom=10")).toStrictEqual({
      center: INITIAL_CENTER,
      zoom: 10,
    });
  });

  it("rejects coordinates and zoom outside the map's range", () => {
    expect(parseMapView("?lat=91&lng=19.885&zoom=30")).toStrictEqual({
      center: INITIAL_CENTER,
      zoom: INITIAL_ZOOM,
    });
    expect(parseMapView("?lat=49.2&lng=181&zoom=-1")).toStrictEqual({
      center: INITIAL_CENTER,
      zoom: INITIAL_ZOOM,
    });
  });
});

describe("withMapView", () => {
  it("sets the viewport params on a copy of the URL", () => {
    const url = new URL("https://example.com/trail?theme=dark#map");

    expect(withMapView(url, { center: [19.885, 49.265], zoom: 12.2 }).href).toBe(
      "https://example.com/trail?theme=dark&lat=49.265&lng=19.885&zoom=12.2#map",
    );
    expect(url.href).toBe("https://example.com/trail?theme=dark#map");
  });

  it("rounds the viewport to a shareable precision", () => {
    const url = withMapView(new URL("https://example.com/"), {
      center: [19.123456789, 49.987654321],
      zoom: 12.3456,
    });

    expect(url.searchParams.get("lat")).toBe("49.98765");
    expect(url.searchParams.get("lng")).toBe("19.12346");
    expect(url.searchParams.get("zoom")).toBe("12.35");
  });

  it("replaces stale viewport params instead of appending duplicates", () => {
    const url = withMapView(new URL("https://example.com/?lat=1&lng=2&zoom=3"), {
      center: [19.885, 49.265],
      zoom: 12.2,
    });

    expect(url.searchParams.getAll("lat")).toStrictEqual(["49.265"]);
    expect(url.searchParams.getAll("lng")).toStrictEqual(["19.885"]);
    expect(url.searchParams.getAll("zoom")).toStrictEqual(["12.2"]);
  });

  it("round-trips through parseMapView", () => {
    const view = { center: [19.885, 49.265] as [number, number], zoom: 12.2 };
    const url = withMapView(new URL("https://example.com/"), view);

    expect(parseMapView(url.search)).toStrictEqual(view);
  });
});
