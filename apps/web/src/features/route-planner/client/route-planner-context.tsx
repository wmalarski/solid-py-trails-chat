import type { Accessor, Component, ParentProps } from "solid-js";
import { createContext, createEffect, createSignal, useContext } from "solid-js";

import type { NewRoutePoint, RoutePoint, RoutePointTarget } from "./route-planner-model";
import {
  addRoutePoint,
  moveRoutePoint,
  removeRoutePoint,
  reverseRoutePoints,
} from "./route-planner-model";
import { parseRoutePoints, withRoutePoints } from "./route-planner-url";

export type RoutePlanner = RoutePointTarget & {
  points: Accessor<RoutePoint[]>;
  removePoint: (id: string) => void;
  movePoint: (from: number, to: number) => void;
  reverse: () => void;
  reset: () => void;
};

/** Assigns ids to seed points, keeping the first entry for a duplicate key. */
const seedRoutePoints = (sourcePoints: readonly NewRoutePoint[]): RoutePoint[] => {
  const seeded: RoutePoint[] = [];
  const seenKeys = new Set<string>();

  for (const point of sourcePoints) {
    if (seenKeys.has(point.key)) {
      continue;
    }

    seenKeys.add(point.key);
    seeded.push({ ...point, id: `route-point-${seeded.length + 1}` });
  }

  return seeded;
};

const createRoutePlanner = (sourcePoints: () => readonly NewRoutePoint[]): RoutePlanner => {
  let nextId = 0;

  // Writable derived signal: the seed re-runs when `sourcePoints` changes, and
  // a later add/remove/move writes through the setter. Seeded ids stay stable
  // by position, so a re-seed does not churn the list.
  const [points, setPoints] = createSignal<RoutePoint[]>(() => {
    const seeded = seedRoutePoints(sourcePoints());
    nextId = Math.max(nextId, seeded.length);
    return seeded;
  });

  const addPoint = (point: NewRoutePoint) => {
    setPoints((current) => {
      if (current.some((existing) => existing.key === point.key)) {
        return current;
      }

      nextId += 1;
      return addRoutePoint(current, { ...point, id: `route-point-${nextId}` });
    });
  };

  const hasPoint = (key: string) => points().some((point) => point.key === key);

  const removePoint = (id: string) => {
    setPoints((current) => removeRoutePoint(current, id));
  };

  const movePoint = (from: number, to: number) => {
    setPoints((current) => moveRoutePoint(current, from, to));
  };

  const reverse = () => {
    setPoints((current) => reverseRoutePoints(current));
  };

  const reset = () => {
    setPoints([]);
  };

  return { points, addPoint, hasPoint, removePoint, movePoint, reverse, reset };
};

const RoutePlannerContext = createContext<RoutePlanner>();

/** URL points win over a seed prop, so a shared link reproduces the sender's route. */
const readRoutePointsFromUrl = (): readonly NewRoutePoint[] =>
  typeof window === "undefined" ? [] : parseRoutePoints(window.location.search);

/**
 * Owns the route list used by both the map and the planner panel. A provider
 * rather than a module singleton keeps the state request-scoped if the app
 * ever renders on the server.
 *
 * `sourcePoints` is a source, not a one-time snapshot: changing it re-seeds the
 * list, replacing local edits. Keep the name free of the `initial`/`default`
 * prefix, which Solid's reactivity lint treats as an intentional snapshot. A
 * non-empty route in the page URL takes precedence over this seed, and every
 * later edit is mirrored back into the URL with `replaceState`.
 */
export const RoutePlannerProvider: Component<
  ParentProps<{ sourcePoints?: readonly NewRoutePoint[] }>
> = (props) => {
  const urlPoints = readRoutePointsFromUrl();
  const planner = createRoutePlanner(() =>
    urlPoints.length > 0 ? urlPoints : (props.sourcePoints ?? []),
  );

  createEffect(
    () => planner.points(),
    (points) => {
      if (typeof window === "undefined") {
        return;
      }

      const url = withRoutePoints(new URL(window.location.href), points);

      if (url.href !== window.location.href) {
        window.history.replaceState(window.history.state, "", url);
      }
    },
  );

  return <RoutePlannerContext value={planner}>{props.children}</RoutePlannerContext>;
};

export const useRoutePlanner = () => useContext(RoutePlannerContext);
