import { Badge } from "@app/ui/badge";
import { Card, CardDescription, CardHeader, CardTitle } from "@app/ui/card";
import { render } from "@solidjs/web";
import type {
  ExpressionSpecification,
  GeoJSONSource,
  Map as MapLibreMap,
  MapGeoJSONFeature,
  MapLayerMouseEvent,
  Popup as MapLibrePopup,
  PopupOptions,
} from "maplibre-gl";
import { Show } from "solid-js";

import type { TrailEndpointCollection } from "~/features/map/client/data/trail-endpoints";
import { EMPTY_TRAIL_ENDPOINTS } from "~/features/map/client/data/trail-endpoints";
import { offsetTrailCollection } from "~/features/map/client/data/trails";
import type { TrailCollection } from "~/features/map/trails";
import { EMPTY_TRAILS } from "~/features/map/trails";
import { AddToRouteButton } from "~/features/route-planner/client/route-planner-add-button";
import type {
  NewRoutePoint,
  RoutePointTarget,
} from "~/features/route-planner/client/workspace/route-planner-model";
import type { useI18n } from "~/integrations/i18n";

import {
  featureCoordinate,
  isRouteColour,
  legendLabel,
  networkLabel,
  ROUTE_COLOUR_EXPRESSION,
  TERRAIN_URL,
  TRAIL_ENDPOINT_STYLE,
} from "./trail-map-model";

type MaplibreModule = { Popup: new (options?: PopupOptions) => MapLibrePopup };
type Translate = ReturnType<typeof useI18n>["t"];

const TRAILS_SOURCE = "trails";
const TRAILS_LAYER = "trails-line";
const TRAIL_ENDPOINTS_SOURCE = "trail-endpoints";
const TRAIL_ENDPOINTS_LAYER = "trail-endpoints-dot";
const HOVER_STATE = "hover";
const FEATURE_STATE = "feature-state";
const ENDPOINT_LABEL = "map.popup.endpoint";

/** The trail start/end dots are the only trail feature that takes pointer input. */
export const TRAIL_ENDPOINT_LAYER_IDS = [TRAIL_ENDPOINTS_LAYER];

/**
 * Shared trails are nudged apart in lanes. The feature's `laneOffset` is the
 * lane index relative to the shared path's centre, and this spacing turns it
 * into pixels. The casing stays wider than the lane gap so parallel lines keep
 * a visible white separation.
 */
const TRAIL_OFFSET: ExpressionSpecification = [
  "interpolate",
  ["linear"],
  ["zoom"],
  10,
  ["*", ["get", "laneOffset"], 4.5],
  14,
  ["*", ["get", "laneOffset"], 7],
];

/** Adds the hillshade under the basemap roads and labels. */
export const addTerrainLayer = (map: MapLibreMap) => {
  map.addSource("terrain-dem", {
    type: "raster-dem",
    url: TERRAIN_URL,
    tileSize: 512,
    encoding: "terrarium",
    attribution: "Terrain © Mapterhorn",
  });

  // Appending the hillshade would wash out the very detail the map is for, so
  // insert it below the first line or symbol layer instead.
  const hillshadeBefore = map
    .getStyle()
    .layers.find((layer) => layer.type === "line" || layer.type === "symbol")?.id;

  map.addLayer(
    {
      id: "terrain-hillshade",
      type: "hillshade",
      source: "terrain-dem",
      paint: {
        "hillshade-exaggeration": 0.2,
        "hillshade-shadow-color": "#334155",
        "hillshade-highlight-color": "#f8fafc",
        "hillshade-accent-color": "#64748b",
      },
    },
    hillshadeBefore,
  );
};

/**
 * Adds the trail source, its dashed casing/line layers, and the interactive
 * start/end dot layer. The source starts empty because tiles arrive from the
 * viewport loader after the map is ready. The lines themselves carry no hover
 * state and no popup; only the derived endpoints do.
 */
export const addTrailLayers = (map: MapLibreMap, attribution: string) => {
  map.addSource(TRAILS_SOURCE, {
    type: "geojson",
    data: EMPTY_TRAILS,
    attribution,
  });

  // The solid casing reads as the paper a route is printed on, so the gaps in
  // the dashed line stay light instead of exposing the basemap underneath.
  map.addLayer({
    id: "trails-casing",
    type: "line",
    source: TRAILS_SOURCE,
    layout: { "line-cap": "round", "line-join": "round" },
    paint: {
      "line-color": "#f8fafc",
      "line-opacity": 0.85,
      "line-width": ["interpolate", ["linear"], ["zoom"], 10, 4, 14, 6.5],
      "line-offset": TRAIL_OFFSET,
    },
  });

  map.addLayer({
    id: TRAILS_LAYER,
    type: "line",
    source: TRAILS_SOURCE,
    layout: { "line-cap": "round", "line-join": "round" },
    paint: {
      "line-color": ROUTE_COLOUR_EXPRESSION,
      "line-width": ["interpolate", ["linear"], ["zoom"], 10, 2, 14, 3.5],
      "line-dasharray": [3, 2],
      "line-offset": TRAIL_OFFSET,
    },
  });

  map.addSource(TRAIL_ENDPOINTS_SOURCE, {
    type: "geojson",
    data: EMPTY_TRAIL_ENDPOINTS,
  });

  map.addLayer({
    id: TRAIL_ENDPOINTS_LAYER,
    type: "circle",
    source: TRAIL_ENDPOINTS_SOURCE,
    minzoom: 9,
    paint: {
      "circle-color": [
        "case",
        ["boolean", [FEATURE_STATE, HOVER_STATE], false],
        "#06b6d4",
        TRAIL_ENDPOINT_STYLE.colour,
      ],
      "circle-radius": [
        "interpolate",
        ["linear"],
        ["zoom"],
        9,
        ["case", ["boolean", [FEATURE_STATE, HOVER_STATE], false], 6, 4],
        14,
        ["case", ["boolean", [FEATURE_STATE, HOVER_STATE], false], 9, 6],
      ],
      "circle-stroke-color": "#ffffff",
      "circle-stroke-width": 2,
    },
  });
};

/** Replaces the trail source data as viewport tiles arrive. */
export const setTrailData = (map: MapLibreMap, data: TrailCollection) => {
  const source = map.getSource<GeoJSONSource>(TRAILS_SOURCE);

  void source?.setData(offsetTrailCollection(data));
};

/** Replaces the derived start/end markers after a viewport refresh. */
export const setTrailEndpointData = (map: MapLibreMap, data: TrailEndpointCollection) => {
  const source = map.getSource<GeoJSONSource>(TRAIL_ENDPOINTS_SOURCE);

  void source?.setData(data);
};

/** Popup contents, rendered into MapLibre's DOM rather than the app tree. */
const TrailEndpointPopup = (props: {
  name: string;
  network: string | null;
  marking: string | null;
  point: NewRoutePoint;
  route: RoutePointTarget;
  addLabel: string;
  addStartLabel: string;
  addedLabel: string;
}) => (
  <Card size="sm" class="w-56 gap-1 rounded-none bg-transparent py-0 ring-0">
    <CardHeader class="gap-1 px-0">
      <CardTitle class="pe-4 text-sm">{props.name}</CardTitle>
      <Show when={props.network}>
        {(network) => (
          <Badge variant="secondary" class="w-fit">
            {network()}
          </Badge>
        )}
      </Show>
    </CardHeader>
    <CardDescription class="text-xs">{props.point.detail}</CardDescription>
    <Show when={props.marking}>
      {(marking) => <CardDescription class="text-xs">{marking()}</CardDescription>}
    </Show>
    <AddToRouteButton
      point={props.point}
      route={props.route}
      label={props.addLabel}
      startLabel={props.addStartLabel}
      addedLabel={props.addedLabel}
    />
  </Card>
);

/**
 * Wires hover highlighting and the click popup onto the derived trail
 * start/end markers. Returns a disposer for the popup's Solid tree; call it
 * before the map is removed.
 */
export const bindTrailEndpointInteractions = (
  map: MapLibreMap,
  maplibre: MaplibreModule,
  t: Translate,
  route: RoutePointTarget,
) => {
  let hovered: string | number | undefined;
  let popup: MapLibrePopup | undefined;
  let disposePopup: (() => void) | undefined;

  const clearHover = () => {
    if (hovered === undefined) {
      return;
    }

    map.setFeatureState({ source: TRAIL_ENDPOINTS_SOURCE, id: hovered }, { [HOVER_STATE]: false });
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
    const coordinates = featureCoordinate(feature, [event.lngLat.lng, event.lngLat.lat]);
    const name =
      typeof feature.properties?.name === "string" ? feature.properties.name : t(ENDPOINT_LABEL);
    const network =
      typeof feature.properties?.network === "string" ? feature.properties.network : null;
    const colour: unknown = feature.properties?.colour;
    const routeColour = typeof colour === "string" ? colour : undefined;
    const point: NewRoutePoint = {
      key: `endpoint:${feature.id ?? `${coordinates[0]},${coordinates[1]}`}`,
      name,
      detail: t(ENDPOINT_LABEL),
      kind: "endpoint",
      coordinates,
    };
    const content = document.createElement("div");
    const dispose = render(
      () => (
        <TrailEndpointPopup
          name={name}
          network={networkLabel(t, network)}
          marking={
            isRouteColour(routeColour)
              ? t("map.popup.marking", { colour: legendLabel(t, routeColour) })
              : null
          }
          point={point}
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

  map.on("mousemove", TRAIL_ENDPOINTS_LAYER, (event: MapLayerMouseEvent) => {
    const feature = event.features?.[0];

    if (!feature || feature.id === undefined) {
      return;
    }

    if (!map.getCanvas().style.cursor) {
      map.getCanvas().style.cursor = "pointer";
    }

    if (hovered === feature.id) {
      return;
    }

    clearHover();
    hovered = feature.id;
    map.setFeatureState(
      { source: TRAIL_ENDPOINTS_SOURCE, id: feature.id },
      { [HOVER_STATE]: true },
    );
  });

  map.on("mouseleave", TRAIL_ENDPOINTS_LAYER, () => {
    map.getCanvas().style.cursor = "";
    clearHover();
  });

  map.on("click", TRAIL_ENDPOINTS_LAYER, (event: MapLayerMouseEvent) => {
    const feature = event.features?.[0];

    if (feature) {
      openPopup(event, feature);
    }
  });

  return () => {
    closePopup();
  };
};
