import { Badge } from "@app/ui/badge";
import { Card, CardDescription, CardHeader, CardTitle } from "@app/ui/card";
import { render } from "@solidjs/web";
import type {
  ExpressionSpecification,
  FilterSpecification,
  Map as MapLibreMap,
  MapGeoJSONFeature,
  MapLayerMouseEvent,
  Popup as MapLibrePopup,
  PopupOptions,
} from "maplibre-gl";
import { Show } from "solid-js";

import {
  featureCoordinate,
  MARKER_STYLES,
  PEAK_KINDS,
  placeElevation,
  placeKindFromFeature,
  placeKindLabel,
  placeName,
  POI_KINDS,
} from "~/features/map/client/maplibre/trail-map-model";
import { AddToRouteButton } from "~/features/route-planner/client/route-planner-add-button";
import type {
  NewRoutePoint,
  RoutePointTarget,
} from "~/features/route-planner/client/workspace/route-planner-model";
import { formatRouteCoordinate } from "~/features/route-planner/client/workspace/route-planner-model";
import type { useI18n } from "~/integrations/i18n";

type MaplibreModule = { Popup: new (options?: PopupOptions) => MapLibrePopup };
type Translate = ReturnType<typeof useI18n>["t"];

/** The Liberty style's vector source; peaks and POIs are already in its tiles. */
const BASEMAP_SOURCE = "openmaptiles";
const PEAK_SOURCE_LAYER = "mountain_peak";
const POI_SOURCE_LAYER = "poi";

const PEAK_MARKER_LAYER = "places-peak-marker";
const PEAK_LABEL_LAYER = "places-peak-label";
const POI_MARKER_LAYER = "places-poi-marker";
const POI_LABEL_LAYER = "places-poi-label";

const PLACE_LAYERS = [PEAK_MARKER_LAYER, PEAK_LABEL_LAYER, POI_MARKER_LAYER, POI_LABEL_LAYER];

/** Layers a bare-map click must ignore when it looks for empty space. */
export const PLACE_LAYER_IDS = PLACE_LAYERS;

const HOVER_STATE = "hover";
const FEATURE_STATE = "feature-state";

const PEAK_FILTER: FilterSpecification = ["match", ["get", "class"], [...PEAK_KINDS], true, false];

const POI_FILTER: FilterSpecification = ["match", ["get", "subclass"], [...POI_KINDS], true, false];

const hoveredRadius = (base: number, hovered: number): ExpressionSpecification => [
  "case",
  ["boolean", [FEATURE_STATE, HOVER_STATE], false],
  hovered,
  base,
];

const HOVER_COLOUR = "#06b6d4";

/**
 * Adds the peak/pass, viewpoint, and hut marker layers on top of the basemap
 * source. The data is already in the vector tiles, so no request is made; the
 * layers only style and label features the style does not draw by default.
 */
export const addPlaceLayers = (map: MapLibreMap) => {
  if (!map.getSource(BASEMAP_SOURCE)) {
    return;
  }

  map.addLayer({
    id: PEAK_MARKER_LAYER,
    type: "circle",
    source: BASEMAP_SOURCE,
    "source-layer": PEAK_SOURCE_LAYER,
    minzoom: 8,
    filter: PEAK_FILTER,
    paint: {
      "circle-color": [
        "case",
        ["boolean", [FEATURE_STATE, HOVER_STATE], false],
        HOVER_COLOUR,
        [
          "match",
          ["get", "class"],
          "peak",
          MARKER_STYLES.peak.colour,
          "volcano",
          MARKER_STYLES.volcano.colour,
          "saddle",
          MARKER_STYLES.saddle.colour,
          "#475569",
        ],
      ],
      "circle-stroke-color": "#ffffff",
      "circle-stroke-width": 1.5,
      "circle-radius": [
        "interpolate",
        ["linear"],
        ["zoom"],
        8,
        hoveredRadius(3, 5),
        14,
        hoveredRadius(6, 9),
      ],
    },
  });

  map.addLayer({
    id: PEAK_LABEL_LAYER,
    type: "symbol",
    source: BASEMAP_SOURCE,
    "source-layer": PEAK_SOURCE_LAYER,
    minzoom: 10,
    filter: PEAK_FILTER,
    layout: {
      "text-field": [
        "case",
        ["all", ["has", "name"], ["has", "ele"]],
        ["concat", ["get", "name"], "\n", ["to-string", ["get", "ele"]], " m"],
        ["has", "name"],
        ["get", "name"],
        ["has", "ele"],
        ["concat", ["to-string", ["get", "ele"]], " m"],
        ["get", "name:en"],
      ],
      "text-font": ["Noto Sans Regular"],
      "text-size": ["interpolate", ["linear"], ["zoom"], 10, 10, 15, 12],
      "text-offset": [0, 1.1],
      "text-anchor": "top",
      "text-max-width": 9,
      "text-optional": true,
      "symbol-sort-key": ["coalesce", ["get", "rank"], 100],
    },
    paint: {
      "text-color": "#334155",
      "text-halo-color": "#ffffff",
      "text-halo-width": 1.4,
      "text-halo-blur": 0.4,
    },
  });

  map.addLayer({
    id: POI_MARKER_LAYER,
    type: "circle",
    source: BASEMAP_SOURCE,
    "source-layer": POI_SOURCE_LAYER,
    minzoom: 9,
    filter: POI_FILTER,
    paint: {
      "circle-color": [
        "case",
        ["boolean", [FEATURE_STATE, HOVER_STATE], false],
        HOVER_COLOUR,
        [
          "match",
          ["get", "subclass"],
          "viewpoint",
          MARKER_STYLES.viewpoint.colour,
          "alpine_hut",
          MARKER_STYLES.alpine_hut.colour,
          "wilderness_hut",
          MARKER_STYLES.wilderness_hut.colour,
          "#475569",
        ],
      ],
      "circle-stroke-color": "#ffffff",
      "circle-stroke-width": 1.5,
      "circle-radius": [
        "interpolate",
        ["linear"],
        ["zoom"],
        9,
        hoveredRadius(3, 5),
        14,
        hoveredRadius(5.5, 8.5),
      ],
    },
  });

  map.addLayer({
    id: POI_LABEL_LAYER,
    type: "symbol",
    source: BASEMAP_SOURCE,
    "source-layer": POI_SOURCE_LAYER,
    minzoom: 11,
    filter: POI_FILTER,
    layout: {
      "text-field": ["coalesce", ["get", "name"], ["get", "name:en"]],
      "text-font": ["Noto Sans Regular"],
      "text-size": ["interpolate", ["linear"], ["zoom"], 11, 10, 16, 12],
      "text-offset": [0, 1.1],
      "text-anchor": "top",
      "text-max-width": 9,
      "text-optional": true,
      "symbol-sort-key": ["coalesce", ["get", "rank"], 100],
    },
    paint: {
      "text-color": "#1e293b",
      "text-halo-color": "#ffffff",
      "text-halo-width": 1.4,
      "text-halo-blur": 0.4,
    },
  });
};

/** Popup contents, rendered into MapLibre's DOM rather than the app tree. */
const PlacePopup = (props: {
  name: string | null;
  kind: string;
  elevation: string | null;
  routePoint: NewRoutePoint;
  route: RoutePointTarget;
  addLabel: string;
  addStartLabel: string;
  addedLabel: string;
}) => (
  <Card size="sm" class="w-56 gap-1 rounded-none bg-transparent py-0 ring-0">
    <CardHeader class="gap-1 px-0">
      <CardTitle class="pe-4 text-sm">{props.name ?? props.kind}</CardTitle>
      <Show when={props.name}>
        <Badge variant="secondary" class="w-fit">
          {props.kind}
        </Badge>
      </Show>
    </CardHeader>
    <Show when={props.elevation}>
      {(elevation) => <CardDescription class="text-xs">{elevation()}</CardDescription>}
    </Show>
    <AddToRouteButton
      point={props.routePoint}
      route={props.route}
      label={props.addLabel}
      startLabel={props.addStartLabel}
      addedLabel={props.addedLabel}
    />
  </Card>
);

/** Reads the source layer from a delegated feature, falling back to its layer id. */
const sourceLayerOf = (feature: MapGeoJSONFeature): string | null => {
  if (feature.sourceLayer) {
    return feature.sourceLayer;
  }

  const layerId = feature.layer?.id;

  if (layerId === PEAK_MARKER_LAYER || layerId === PEAK_LABEL_LAYER) {
    return PEAK_SOURCE_LAYER;
  }

  if (layerId === POI_MARKER_LAYER || layerId === POI_LABEL_LAYER) {
    return POI_SOURCE_LAYER;
  }

  return null;
};

/**
 * Wires hover highlighting and the click popup onto the place layers, matching
 * the trail interaction. Returns a disposer for the popup's Solid tree; call it
 * before the map is removed.
 */
export const bindPlaceInteractions = (
  map: MapLibreMap,
  maplibre: MaplibreModule,
  t: Translate,
  route: RoutePointTarget,
) => {
  let hovered: { sourceLayer: string; id: string | number } | undefined;
  let popup: MapLibrePopup | undefined;
  let disposePopup: (() => void) | undefined;

  const clearHover = () => {
    if (!hovered) {
      return;
    }

    map.setFeatureState(
      { source: BASEMAP_SOURCE, sourceLayer: hovered.sourceLayer, id: hovered.id },
      { [HOVER_STATE]: false },
    );
    hovered = undefined;
  };

  /** Detaches the current popup, including the Solid tree rendered into it. */
  const closePopup = () => {
    const current = popup;
    const dispose = disposePopup;
    popup = undefined;
    disposePopup = undefined;
    current?.remove();
    dispose?.();
  };

  const popupRoute: RoutePointTarget = {
    ...route,
    addPoint: (point, placement) => {
      route.addPoint(point, placement);
      closePopup();
    },
  };

  const openPopup = (event: MapLayerMouseEvent, feature: MapGeoJSONFeature) => {
    const sourceLayer = sourceLayerOf(feature);

    if (!sourceLayer) {
      return;
    }

    const kind = placeKindFromFeature(sourceLayer, feature.properties);

    if (!kind) {
      return;
    }

    const elevation = placeElevation(feature.properties);
    const kindLabel = placeKindLabel(t, kind);
    const name = placeName(feature.properties);
    const coordinates = featureCoordinate(feature, [event.lngLat.lng, event.lngLat.lat]);
    const elevationLabel =
      elevation === null ? null : t("map.places.elevation", { metres: Math.round(elevation) });
    const routePoint: NewRoutePoint = {
      key: `place:${sourceLayer}:${feature.id ?? formatRouteCoordinate(coordinates)}`,
      name: name ?? kindLabel,
      detail: [kindLabel, elevationLabel].filter(Boolean).join(" · "),
      kind: "place",
      coordinates,
    };
    const content = document.createElement("div");
    const dispose = render(
      () => (
        <PlacePopup
          name={name}
          kind={kindLabel}
          elevation={elevationLabel}
          routePoint={routePoint}
          route={popupRoute}
          addLabel={t("route.add")}
          addStartLabel={t("route.addStart")}
          addedLabel={t("route.added")}
        />
      ),
      content,
    );

    closePopup();

    const nextPopup = new maplibre.Popup({
      closeButton: true,
      offset: 10,
      maxWidth: "260px",
    })
      .setLngLat(event.lngLat)
      .setDOMContent(content)
      .addTo(map);

    // The close button removes MapLibre's DOM; dispose the Solid tree too.
    nextPopup.on("close", closePopup);
    popup = nextPopup;
    disposePopup = dispose;
  };

  map.on("mousemove", PLACE_LAYERS, (event: MapLayerMouseEvent) => {
    const feature = event.features?.[0];
    const sourceLayer = feature ? sourceLayerOf(feature) : null;

    if (!feature || feature.id === undefined || !sourceLayer) {
      return;
    }

    if (!map.getCanvas().style.cursor) {
      map.getCanvas().style.cursor = "pointer";
    }

    if (hovered?.sourceLayer === sourceLayer && hovered.id === feature.id) {
      return;
    }

    clearHover();
    hovered = { sourceLayer, id: feature.id };
    map.setFeatureState(
      { source: BASEMAP_SOURCE, sourceLayer, id: feature.id },
      { [HOVER_STATE]: true },
    );
  });

  map.on("mouseleave", PLACE_LAYERS, () => {
    map.getCanvas().style.cursor = "";
    clearHover();
  });

  map.on("click", PLACE_LAYERS, (event: MapLayerMouseEvent) => {
    const feature = event.features?.[0];

    if (feature) {
      openPopup(event, feature);
    }
  });

  return () => {
    closePopup();
  };
};
