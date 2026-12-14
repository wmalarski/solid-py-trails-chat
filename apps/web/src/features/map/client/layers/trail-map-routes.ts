/**
 * Chooses which routes the map draws. This is map policy — the workspace tab
 * owns one route source — while the route planner supplies the points.
 */

import type { Accessor } from "solid-js";

import type { NewRoutePoint } from "~/features/route-planner/client/workspace/route-planner-model";
import type { RouteGeometry, RoutePlan } from "~/features/route-planner/worker/contract";
import type { WorkspaceTab } from "~/features/workspace/client/workspace-tab-context";

import type { RouteFeatureCollection, RouteLine } from "./trail-map-route-geojson";
import { routeFeatureCollection, routesFeatureCollection } from "./trail-map-route-geojson";

/** The route sources the map can draw, read lazily for the active tab. */
export type RouteOverlaySource = {
  tab: Accessor<WorkspaceTab>;
  /** The planner draft, drawn with numbered stops. */
  draftPoints: Accessor<readonly NewRoutePoint[]>;
  /** The draft's routed line, or `null` until the router answers. */
  draftGeometry: Accessor<RouteGeometry | null>;
  /** The chat context snapshots. */
  chatRoutes: Accessor<readonly RoutePlan[]>;
  /** The saved library; only routes with `visible` draw on the Routes tab. */
  libraryRoutes: Accessor<readonly RoutePlan[]>;
};

const toRouteLine = (route: RoutePlan): RouteLine => ({
  points: route.points,
  coordinates: route.geometry?.coordinates,
});

/**
 * Chooses the routes the map draws. Each tab owns one source, so the map never
 * mixes the draft with saved or chat-selected routes.
 */
export const routeOverlayCollection = (source: RouteOverlaySource): RouteFeatureCollection => {
  const tab = source.tab();

  switch (tab) {
    case "planner": {
      return routeFeatureCollection(source.draftPoints(), source.draftGeometry()?.coordinates);
    }
    case "chat": {
      return routesFeatureCollection(source.chatRoutes().map((route) => toRouteLine(route)));
    }
    case "routes": {
      return routesFeatureCollection(
        source
          .libraryRoutes()
          .filter((route) => route.visible)
          .map((route) => toRouteLine(route)),
      );
    }
    default: {
      // A new workspace tab must choose its own route source, not fall through.
      throw new Error(`Unexpected workspace tab: ${String(tab)}`);
    }
  }
};
