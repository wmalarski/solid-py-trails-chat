/**
 * Chooses which routes the map draws. This is map policy — the workspace tab
 * owns one route source — while the route planner supplies the points.
 */

import type { Accessor } from "solid-js";

import type { NewRoutePoint } from "~/features/route-planner/client/workspace/route-planner-model";
import type { RoutePlan } from "~/features/route-planner/worker/contract";
import type { WorkspaceTab } from "~/features/workspace/client/workspace-tab-context";

import type { RouteFeatureCollection } from "./trail-map-route-geojson";
import { routeFeatureCollection, routeLinesFeatureCollection } from "./trail-map-route-geojson";

/** The route sources the map can draw, read lazily for the active tab. */
export type RouteOverlaySource = {
  tab: Accessor<WorkspaceTab>;
  /** The planner draft, drawn with numbered stops. */
  draftPoints: Accessor<readonly NewRoutePoint[]>;
  /** The chat context snapshots. */
  chatRoutes: Accessor<readonly RoutePlan[]>;
  /** The saved library; only routes with `visible` draw on the Routes tab. */
  libraryRoutes: Accessor<readonly RoutePlan[]>;
};

/**
 * Chooses the routes the map draws. Each tab owns one source, so the map never
 * mixes the draft with saved or chat-selected routes.
 */
export const routeOverlayCollection = (source: RouteOverlaySource): RouteFeatureCollection => {
  const tab = source.tab();

  switch (tab) {
    case "planner": {
      return routeFeatureCollection(source.draftPoints());
    }
    case "chat": {
      return routeLinesFeatureCollection(source.chatRoutes().map((route) => route.points));
    }
    case "routes": {
      return routeLinesFeatureCollection(
        source
          .libraryRoutes()
          .filter((route) => route.visible)
          .map((route) => route.points),
      );
    }
    default: {
      // A new workspace tab must choose its own route source, not fall through.
      throw new Error(`Unexpected workspace tab: ${String(tab)}`);
    }
  }
};
