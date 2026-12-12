import { render } from "@solidjs/web";
import { createSignal, flush } from "solid-js";
import { afterEach, describe, expect, it } from "vite-plus/test";

import { RoutePlannerProvider, useRoutePlanner } from "./route-planner-context";
import type { NewRoutePoint, RoutePoint } from "./route-planner-model";
import { parseRoutePoints, withRoutePoints } from "./route-planner-url";

const makePoint = (key: string): NewRoutePoint => ({
  key,
  name: key,
  detail: null,
  kind: "custom",
  coordinates: [0, 0],
});

const ids = (points: readonly RoutePoint[]) => points.map((point) => point.id);

const setUrlRoute = (points: readonly NewRoutePoint[]) => {
  window.history.replaceState(null, "", withRoutePoints(new URL(window.location.href), points));
};

const urlKeys = () => parseRoutePoints(window.location.search).map((point) => point.key);

afterEach(() => {
  const url = new URL(window.location.href);
  url.searchParams.delete("route");
  window.history.replaceState(null, "", url);
});

describe("RoutePlannerProvider", () => {
  it("seeds the signal from initial points and re-seeds when they change", () => {
    const container = document.createElement("div");
    let planner!: ReturnType<typeof useRoutePlanner>;
    let setSourcePoints!: (points: readonly NewRoutePoint[]) => void;

    const Capture = () => {
      planner = useRoutePlanner();
      return null;
    };

    const App = () => {
      const [sourcePoints, setPoints] = createSignal<readonly NewRoutePoint[]>([makePoint("a")]);
      setSourcePoints = setPoints;

      return (
        <RoutePlannerProvider sourcePoints={sourcePoints()}>
          <Capture />
        </RoutePlannerProvider>
      );
    };

    const dispose = render(App, container);

    try {
      expect(planner.points().map((point) => point.key)).toStrictEqual(["a"]);
      expect(ids(planner.points())).toStrictEqual(["route-point-1"]);

      setSourcePoints([makePoint("a"), makePoint("b")]);
      flush();

      expect(planner.points().map((point) => point.key)).toStrictEqual(["a", "b"]);
      expect(ids(planner.points())).toStrictEqual(["route-point-1", "route-point-2"]);

      planner.addPoint(makePoint("c"));
      flush();

      expect(planner.points().map((point) => point.key)).toStrictEqual(["a", "b", "c"]);
      expect(ids(planner.points())).toStrictEqual([
        "route-point-1",
        "route-point-2",
        "route-point-3",
      ]);

      setSourcePoints([makePoint("d")]);
      flush();

      expect(planner.points().map((point) => point.key)).toStrictEqual(["d"]);
      expect(ids(planner.points())).toStrictEqual(["route-point-1"]);
    } finally {
      dispose();
    }
  });

  it("seeds from the URL and mirrors every change back to it", () => {
    const container = document.createElement("div");
    let planner!: ReturnType<typeof useRoutePlanner>;

    const Capture = () => {
      planner = useRoutePlanner();
      return null;
    };

    setUrlRoute([makePoint("a"), makePoint("b")]);

    const App = () => (
      <RoutePlannerProvider sourcePoints={[makePoint("seed")]}>
        <Capture />
      </RoutePlannerProvider>
    );

    const dispose = render(App, container);

    try {
      flush();

      // The shared route wins over the seed prop.
      expect(planner.points().map((point) => point.key)).toStrictEqual(["a", "b"]);
      expect(urlKeys()).toStrictEqual(["a", "b"]);

      planner.addPoint(makePoint("c"));
      flush();
      expect(urlKeys()).toStrictEqual(["a", "b", "c"]);

      planner.movePoint(2, 0);
      flush();
      expect(urlKeys()).toStrictEqual(["c", "a", "b"]);

      planner.reverse();
      flush();
      expect(urlKeys()).toStrictEqual(["b", "a", "c"]);

      planner.removePoint("route-point-1");
      flush();
      expect(urlKeys()).toStrictEqual(["b", "c"]);

      planner.reset();
      flush();
      expect(urlKeys()).toStrictEqual([]);
      expect(new URL(window.location.href).searchParams.has("route")).toBe(false);
    } finally {
      dispose();
    }
  });
});
