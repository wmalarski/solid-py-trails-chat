import type { GeoJSONSource, Map as MapLibreMap } from "maplibre-gl";

import type { RouteFeatureCollection } from "./trail-map-route-geojson";
import { routeFeatureCollection, routeHoverFeatureCollection } from "./trail-map-route-geojson";

const ROUTE_SOURCE = "route-planner";
const ROUTE_LINE_CASING_LAYER = "route-planner-line-casing";
const ROUTE_LINE_LAYER = "route-planner-line";
const ROUTE_POINT_HALO_LAYER = "route-planner-point-halo";
const ROUTE_POINT_LAYER = "route-planner-point";
const ROUTE_POINT_LABEL_LAYER = "route-planner-point-label";
const ROUTE_HOVER_SOURCE = "route-planner-hover";
const ROUTE_HOVER_HALO_LAYER = "route-planner-hover-halo";
const ROUTE_HOVER_LAYER = "route-planner-hover";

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

  map.addSource(ROUTE_HOVER_SOURCE, {
    type: "geojson",
    data: routeHoverFeatureCollection(null),
  });

  map.addLayer({
    id: ROUTE_HOVER_HALO_LAYER,
    type: "circle",
    source: ROUTE_HOVER_SOURCE,
    paint: {
      "circle-color": ROUTE_COLOUR,
      "circle-opacity": 0.25,
      "circle-radius": 11,
    },
  });

  map.addLayer({
    id: ROUTE_HOVER_LAYER,
    type: "circle",
    source: ROUTE_HOVER_SOURCE,
    paint: {
      "circle-color": ROUTE_COLOUR,
      "circle-stroke-color": "#ffffff",
      "circle-stroke-width": 2.5,
      "circle-radius": 5.5,
    },
  });
};

/** Replaces the route source after a tab switch or a draft change. */
export const setRouteData = (map: MapLibreMap, data: RouteFeatureCollection) => {
  const source = map.getSource<GeoJSONSource>(ROUTE_SOURCE);

  if (source) {
    void source.setData(data);
  }
};

/** Moves the elevation-chart hover marker, or hides it when the pointer leaves. */
export const setRouteHover = (map: MapLibreMap, coordinates: readonly [number, number] | null) => {
  const source = map.getSource<GeoJSONSource>(ROUTE_HOVER_SOURCE);

  if (source) {
    void source.setData(routeHoverFeatureCollection(coordinates));
  }
};
