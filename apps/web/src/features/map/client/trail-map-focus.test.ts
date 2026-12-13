import { describe, expect, it } from "vite-plus/test";

import { boundsToLngLat, routeFocusBounds } from "./trail-map-focus";

const point = (coordinates: [number, number]) => ({ coordinates });

describe("routeFocusBounds", () => {
  it("returns null when there is nothing to frame", () => {
    expect(routeFocusBounds([])).toBeNull();
  });

  it("frames a single point as a zero-size box", () => {
    expect(routeFocusBounds([point([19.8972, 49.2513])])).toStrictEqual([
      19.8972, 49.2513, 19.8972, 49.2513,
    ]);
  });

  it("wraps every stop in one box regardless of order", () => {
    expect(
      routeFocusBounds([
        point([19.95, 49.22]),
        point([19.8972, 49.2513]),
        point([19.9275, 49.2331]),
      ]),
    ).toStrictEqual([19.8972, 49.22, 19.95, 49.2513]);
  });
});

describe("boundsToLngLat", () => {
  it("swaps the flat box for the nested LngLat pair MapLibre fits", () => {
    expect(boundsToLngLat([19.8972, 49.22, 19.95, 49.2513])).toStrictEqual([
      [19.8972, 49.22],
      [19.95, 49.2513],
    ]);
  });
});
