import type { Map as MapLibreMap } from "maplibre-gl";
import { describe, expect, it, vi } from "vite-plus/test";

import { setRouteHover } from "./trail-map-route-layer";

describe("setRouteHover", () => {
  it("updates the hover source with the marker position and clears it with null", () => {
    const setData = vi.fn<(data: unknown) => Promise<void>>(() => Promise.resolve());
    const map = {
      getSource: () => ({ setData }),
    } as unknown as MapLibreMap;

    setRouteHover(map, [19.95, 49.22]);
    setRouteHover(map, null);

    expect(setData).toHaveBeenNthCalledWith(1, {
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          properties: { kind: "hover" },
          geometry: { type: "Point", coordinates: [19.95, 49.22] },
        },
      ],
    });
    expect(setData).toHaveBeenNthCalledWith(2, {
      type: "FeatureCollection",
      features: [],
    });
  });
});
