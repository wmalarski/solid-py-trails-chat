import { describe, expect, it } from "vite-plus/test";

import { placeElevation, placeKindFromFeature, placeName } from "./trail-map-model";

describe("placeKindFromFeature", () => {
  it("maps mountain peak classes to place kinds", () => {
    expect(placeKindFromFeature("mountain_peak", { class: "peak" })).toBe("peak");
    expect(placeKindFromFeature("mountain_peak", { class: "volcano" })).toBe("volcano");
    expect(placeKindFromFeature("mountain_peak", { class: "saddle" })).toBe("saddle");
  });

  it("ignores mountain line classes that are not drawn as points", () => {
    expect(placeKindFromFeature("mountain_peak", { class: "cliff" })).toBeNull();
    expect(placeKindFromFeature("mountain_peak", { class: "ridge" })).toBeNull();
    expect(placeKindFromFeature("mountain_peak", { class: "arete" })).toBeNull();
  });

  it("maps POI subclasses to place kinds", () => {
    expect(placeKindFromFeature("poi", { subclass: "viewpoint" })).toBe("viewpoint");
    expect(placeKindFromFeature("poi", { subclass: "alpine_hut" })).toBe("alpine_hut");
    expect(placeKindFromFeature("poi", { subclass: "wilderness_hut" })).toBe("wilderness_hut");
  });

  it("ignores unrelated POIs and source layers", () => {
    expect(placeKindFromFeature("poi", { subclass: "cafe" })).toBeNull();
    expect(placeKindFromFeature("water_name", { class: "lake" })).toBeNull();
    expect(placeKindFromFeature(undefined, { class: "peak" })).toBeNull();
  });
});

describe("placeName", () => {
  it("prefers the display name, then localized fallbacks", () => {
    expect(placeName({ name: "Giewont" })).toBe("Giewont");
    expect(placeName({ "name:en": "Giewont" })).toBe("Giewont");
    expect(placeName({ name_int: "Giewont" })).toBe("Giewont");
    expect(placeName({ name: "  ", "name:en": "Giewont" })).toBe("Giewont");
  });

  it("returns null when no usable name exists", () => {
    expect(placeName({})).toBeNull();
    expect(placeName(null)).toBeNull();
  });
});

describe("placeElevation", () => {
  it("accepts numbers and numeric strings", () => {
    expect(placeElevation({ ele: 1894.5 })).toBe(1894.5);
    expect(placeElevation({ ele: "1378" })).toBe(1378);
  });

  it("rejects missing or non-numeric elevations", () => {
    expect(placeElevation({})).toBeNull();
    expect(placeElevation({ ele: "unknown" })).toBeNull();
    expect(placeElevation(null)).toBeNull();
  });
});
