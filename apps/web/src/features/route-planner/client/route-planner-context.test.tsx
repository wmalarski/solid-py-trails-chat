import { render } from "@solidjs/web";
import { createSignal, flush } from "solid-js";
import { describe, expect, it } from "vite-plus/test";

import { RoutePlannerProvider, useRoutePlanner } from "./route-planner-context";
import type { NewRoutePoint, RoutePoint } from "./route-planner-model";

const makePoint = (key: string): NewRoutePoint => ({
  key,
  name: key,
  detail: null,
  kind: "custom",
  coordinates: [0, 0],
});

const ids = (points: readonly RoutePoint[]) => points.map((point) => point.id);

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
});
