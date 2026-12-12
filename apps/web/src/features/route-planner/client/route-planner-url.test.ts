import { describe, expect, it } from "vite-plus/test";

import type { NewRoutePoint } from "./route-planner-model";
import { parseRoutePoints, withRoutePoints } from "./route-planner-url";

const giewont: NewRoutePoint = {
  key: "place:mountain_peak:101",
  name: "Giewont",
  detail: "Mountain peak · 1894 m",
  kind: "place",
  coordinates: [19.8972, 49.2513],
};

const customPoint: NewRoutePoint = {
  key: "custom:19.95000,49.22000",
  name: "Point on map",
  detail: "49.22000° N, 19.95000° E",
  kind: "custom",
  coordinates: [19.95, 49.22],
};

const encodeRoute = (points: unknown) => new URLSearchParams({ route: JSON.stringify(points) });

describe("parseRoutePoints", () => {
  it("reads the route from the search string", () => {
    expect(
      parseRoutePoints(
        `?${encodeRoute([
          [19.8972, 49.2513, "place", giewont.key, giewont.name, giewont.detail],
          [19.95, 49.22, "custom", customPoint.key, customPoint.name, customPoint.detail],
        ])}`,
      ),
    ).toStrictEqual([giewont, customPoint]);
  });

  it("accepts a search string without the leading question mark", () => {
    expect(
      parseRoutePoints(`${encodeRoute([[19.95, 49.22, "custom", "a", "A", null]])}`),
    ).toStrictEqual([
      {
        key: "a",
        name: "A",
        detail: null,
        kind: "custom",
        coordinates: [19.95, 49.22],
      },
    ]);
  });

  it("returns an empty route when the param is absent", () => {
    expect(parseRoutePoints("")).toStrictEqual([]);
    expect(parseRoutePoints("?lat=49.2&lng=19.9")).toStrictEqual([]);
  });

  it("returns an empty route when the param is not a JSON array", () => {
    expect(parseRoutePoints("?route=not-json")).toStrictEqual([]);
    expect(parseRoutePoints("?route=%7B%7D")).toStrictEqual([]);
  });

  it("drops malformed entries but keeps valid ones", () => {
    expect(
      parseRoutePoints(
        `?${encodeRoute([
          [19.95, 49.22, "custom", "kept", "Kept", null],
          [19.95, 49.22, "unknown", "bad-kind", "Bad", null],
          [181, 49.22, "custom", "bad-longitude", "Bad", null],
          [19.95, 91, "custom", "bad-latitude", "Bad", null],
          ["19.95", 49.22, "custom", "bad-number", "Bad", null],
          [19.95, 49.22, "custom", "bad-detail", "Bad", 42],
          [19.95, 49.22, "custom"],
          "not-a-point",
        ])}`,
      ),
    ).toStrictEqual([
      {
        key: "kept",
        name: "Kept",
        detail: null,
        kind: "custom",
        coordinates: [19.95, 49.22],
      },
    ]);
  });

  it("keeps the first point for a duplicate key", () => {
    expect(
      parseRoutePoints(
        `?${encodeRoute([
          [19.95, 49.22, "custom", "same", "First", null],
          [20.1, 50.1, "custom", "same", "Second", null],
        ])}`,
      ),
    ).toStrictEqual([
      {
        key: "same",
        name: "First",
        detail: null,
        kind: "custom",
        coordinates: [19.95, 49.22],
      },
    ]);
  });
});

describe("withRoutePoints", () => {
  it("writes the route on a copy of the URL and keeps other params", () => {
    const url = new URL("https://example.com/trail?theme=dark&lat=49.2#map");
    const next = withRoutePoints(url, [giewont]);

    expect(parseRoutePoints(next.search)).toStrictEqual([giewont]);
    expect(next.searchParams.get("theme")).toBe("dark");
    expect(next.searchParams.get("lat")).toBe("49.2");
    expect(next.hash).toBe("#map");
    expect(url.searchParams.has("route")).toBe(false);
  });

  it("removes the param for an empty route", () => {
    const url = new URL("https://example.com/?route=%5B%5D&theme=dark");

    expect(withRoutePoints(url, []).href).toBe("https://example.com/?theme=dark");
  });

  it("rounds coordinates to a shareable precision", () => {
    const url = withRoutePoints(new URL("https://example.com/"), [
      { ...giewont, coordinates: [19.123456789, 49.987654321] },
    ]);

    expect(parseRoutePoints(url.search)[0]?.coordinates).toStrictEqual([19.12346, 49.98765]);
  });

  it("replaces a stale route instead of appending duplicates", () => {
    const url = withRoutePoints(new URL("https://example.com/?route=%5B%5D"), [giewont]);

    expect(url.searchParams.getAll("route")).toHaveLength(1);
    expect(parseRoutePoints(url.search)).toStrictEqual([giewont]);
  });

  it("round-trips through parseRoutePoints", () => {
    const points = [giewont, customPoint];
    const url = withRoutePoints(new URL("https://example.com/"), points);

    expect(parseRoutePoints(url.search)).toStrictEqual(points);
  });
});
