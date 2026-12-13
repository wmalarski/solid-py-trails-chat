import type { Map as MapLibreMap } from "maplibre-gl";
import type { Accessor, Component, ParentProps } from "solid-js";
import { createContext, createSignal, useContext } from "solid-js";

import type { MapFocusPoint } from "./trail-map-focus";
import {
  boundsToLngLat,
  FOCUS_DURATION_MS,
  FOCUS_MAX_ZOOM,
  FOCUS_PADDING,
  routeFocusBounds,
} from "./trail-map-focus";

/**
 * The map is a sibling of every panel, so the panels cannot reach it with a
 * callback. They share the live map handle here instead, and an action such as
 * "Show on map" calls the imperative MapLibre method straight from its click
 * handler. The map instance is reactive state; the view change is a command.
 */
type MapViewContextValue = {
  /** The live MapLibre map, `undefined` until the canvas has loaded its style. */
  map: Accessor<MapLibreMap | undefined>;
  /** Publishes a created map, or `undefined` when the canvas tears it down. */
  setMap: (map: MapLibreMap | undefined) => void;
  /** Frames the route's points now; a click before the map loads is ignored. */
  showRoute: (points: readonly MapFocusPoint[]) => void;
};

const MapViewContext = createContext<MapViewContextValue>();

/**
 * Holds the map instance the canvas publishes and the view commands the panels
 * fire. `initialMap` seeds a stub map for tests and stories, where no MapLibre
 * canvas exists.
 */
export const MapViewProvider: Component<ParentProps<{ initialMap?: MapLibreMap }>> = (props) => {
  const [map, setMap] = createSignal<MapLibreMap | undefined>(props.initialMap);

  const showRoute = (points: readonly MapFocusPoint[]) => {
    const bounds = routeFocusBounds(points);
    const target = map();

    if (!target || !bounds) {
      return;
    }

    target.fitBounds(boundsToLngLat(bounds), {
      padding: FOCUS_PADDING,
      maxZoom: FOCUS_MAX_ZOOM,
      duration: FOCUS_DURATION_MS,
    });
  };

  const value: MapViewContextValue = { map, setMap, showRoute };

  return <MapViewContext value={value}>{props.children}</MapViewContext>;
};

export const useMapView = () => {
  const context = useContext(MapViewContext);

  if (!context) {
    throw new Error("MapViewContext not found");
  }

  return context;
};
