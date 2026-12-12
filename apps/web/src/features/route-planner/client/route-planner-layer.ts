import type { GeoJSONSource, Map as MapLibreMap } from "maplibre-gl";

import type { RoutePoint } from "./route-planner-model";
import { routeFeatureCollection } from "./route-planner-model";

const ROUTE_SOURCE = "route-planner";
const ROUTE_LINE_CASING_LAYER = "route-planner-line-casing";
const ROUTE_LINE_LAYER = "route-planner-line";
const ROUTE_POINT_HALO_LAYER = "route-planner-point-halo";
const ROUTE_POINT_LAYER = "route-planner-point";
const ROUTE_POINT_LABEL_LAYER = "route-planner-point-label";

/** Layers a bare-map click must ignore when it looks for empty space. */
export const ROUTE_LAYER_IDS = [
  ROUTE_LINE_CASING_LAYER,
  ROUTE_LINE_LAYER,
  ROUTE_POINT_HALO_LAYER,
  ROUTE_POINT_LAYER,
  ROUTE_POINT_LABEL_LAYER,
];

const ROUTE_COLOUR = "#f97316";

/** Adds the ordered-route line and highlighted point markers above the map. */
export const addRouteLayers = (map: MapLibreMap) => {
  map.addSource(ROUTE_SOURCE, {
    type: "geojson",
    data: routeFeatureCollection([]),
  });

  map.addLayer({
    id: ROUTE_LINE_CASING_LAYER,
    type: "line",
    source: ROUTE_SOURCE,
    filter: ["==", ["get", "kind"], "line"],
    layout: { "line-cap": "round", "line-join": "round" },
    paint: {
      "line-color": "#fff7ed",
      "line-opacity": 0.9,
      "line-width": ["interpolate", ["linear"], ["zoom"], 8, 5, 14, 9],
    },
  });

  map.addLayer({
    id: ROUTE_LINE_LAYER,
    type: "line",
    source: ROUTE_SOURCE,
    filter: ["==", ["get", "kind"], "line"],
    layout: { "line-cap": "round", "line-join": "round" },
    paint: {
      "line-color": ROUTE_COLOUR,
      "line-width": ["interpolate", ["linear"], ["zoom"], 8, 3, 14, 6],
    },
  });

  // A soft halo separates selected points from the basemap markers.
  map.addLayer({
    id: ROUTE_POINT_HALO_LAYER,
    type: "circle",
    source: ROUTE_SOURCE,
    filter: ["==", ["get", "kind"], "point"],
    paint: {
      "circle-color": ROUTE_COLOUR,
      "circle-opacity": 0.28,
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 8, 9, 14, 15],
    },
  });

  map.addLayer({
    id: ROUTE_POINT_LAYER,
    type: "circle",
    source: ROUTE_SOURCE,
    filter: ["==", ["get", "kind"], "point"],
    paint: {
      "circle-color": ROUTE_COLOUR,
      "circle-stroke-color": "#ffffff",
      "circle-stroke-width": 2,
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 8, 5, 14, 8],
    },
  });

  map.addLayer({
    id: ROUTE_POINT_LABEL_LAYER,
    type: "symbol",
    source: ROUTE_SOURCE,
    filter: ["==", ["get", "kind"], "point"],
    layout: {
      "text-field": ["to-string", ["get", "order"]],
      "text-font": ["Noto Sans Regular"],
      "text-size": ["interpolate", ["linear"], ["zoom"], 8, 9, 14, 11],
      "text-allow-overlap": true,
      "text-ignore-placement": true,
    },
    paint: {
      "text-color": "#ffffff",
    },
  });
};

/** Replaces the route source after an add, remove, move, reverse, or reset. */
export const setRouteData = (map: MapLibreMap, points: readonly RoutePoint[]) => {
  const source = map.getSource<GeoJSONSource>(ROUTE_SOURCE);

  if (source) {
    void source.setData(routeFeatureCollection(points));
  }
};
