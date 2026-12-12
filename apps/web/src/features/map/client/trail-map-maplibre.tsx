import { Badge } from "@app/ui/badge";
import { Card, CardDescription, CardHeader, CardTitle } from "@app/ui/card";
import { render } from "@solidjs/web";
import type {
  GeoJSONSource,
  Map as MapLibreMap,
  MapLayerMouseEvent,
  Popup as MapLibrePopup,
  PopupOptions,
} from "maplibre-gl";
import { Show } from "solid-js";

import type { TrailCollection } from "~/features/map/trails";
import { EMPTY_TRAILS } from "~/features/map/trails";
import { AddToRouteButton } from "~/features/route-planner/client/route-planner-add-button";
import type {
  NewRoutePoint,
  RoutePointTarget,
} from "~/features/route-planner/client/route-planner-model";
import type { useI18n } from "~/integrations/i18n";

import type { TrailEndpointCollection } from "./data/trail-endpoints";
import { EMPTY_TRAIL_ENDPOINTS } from "./data/trail-endpoints";
import { withNumericTrailIds } from "./data/trails";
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
const INTERACTIVE_LAYERS = [TRAILS_LAYER, TRAIL_ENDPOINTS_LAYER];

/** Layers a bare-map click must ignore when it looks for empty space. */
export const TRAIL_LAYER_IDS = INTERACTIVE_LAYERS;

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
 * Adds the trail source and its casing/highlight layers. The source starts
 * empty because tiles arrive from the viewport loader after the map is ready.
 * The GeoJSON source can be swapped for PMTiles later without touching layers.
 */
export const addTrailLayers = (map: MapLibreMap, attribution: string) => {
  map.addSource(TRAILS_SOURCE, {
    type: "geojson",
    data: EMPTY_TRAILS,
    attribution,
  });

  map.addLayer({
    id: "trails-casing",
    type: "line",
    source: TRAILS_SOURCE,
    layout: { "line-cap": "round", "line-join": "round" },
    paint: {
      "line-color": "#f8fafc",
      "line-opacity": 0.75,
      "line-width": ["interpolate", ["linear"], ["zoom"], 10, 4, 14, 7],
    },
  });

  map.addLayer({
    id: TRAILS_LAYER,
    type: "line",
    source: TRAILS_SOURCE,
    layout: { "line-cap": "round", "line-join": "round" },
    paint: {
      "line-color": [
        "case",
        ["boolean", [FEATURE_STATE, HOVER_STATE], false],
        "#06b6d4",
        ROUTE_COLOUR_EXPRESSION,
      ],
      "line-width": [
        "interpolate",
        ["linear"],
        ["zoom"],
        10,
        ["case", ["boolean", [FEATURE_STATE, HOVER_STATE], false], 3.5, 2],
        14,
        ["case", ["boolean", [FEATURE_STATE, HOVER_STATE], false], 7.5, 5],
      ],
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

  void source?.setData(withNumericTrailIds(data));
};

/** Replaces the derived start/end markers after a viewport refresh. */
export const setTrailEndpointData = (map: MapLibreMap, data: TrailEndpointCollection) => {
  const source = map.getSource<GeoJSONSource>(TRAIL_ENDPOINTS_SOURCE);

  void source?.setData(data);
};

/** Popup contents, rendered into MapLibre's DOM rather than the app tree. */
const TrailPopup = (props: {
  name: string;
  network: string | null;
  marking: string | null;
  caption?: string | null;
  add?: {
    point: NewRoutePoint;
    route: RoutePointTarget;
    label: string;
    addedLabel: string;
  };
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
    <Show when={props.caption}>
      {(caption) => <CardDescription class="text-xs">{caption()}</CardDescription>}
    </Show>
    <Show when={props.marking}>
      {(marking) => <CardDescription class="text-xs">{marking()}</CardDescription>}
    </Show>
    <Show when={props.add}>
      {(add) => (
        <AddToRouteButton
          added={add().route.hasPoint(add().point.key)}
          label={add().label}
          addedLabel={add().addedLabel}
          onAdd={() => add().route.addPoint(add().point)}
        />
      )}
    </Show>
  </Card>
);

/**
 * Wires hover highlighting and the click popup onto the trail lines and their
 * start/end markers. Returns a disposer for the popup's Solid tree; call it
 * before the map is removed.
 */
export const bindTrailInteractions = (
  map: MapLibreMap,
  maplibre: MaplibreModule,
  t: Translate,
  route: RoutePointTarget,
) => {
  let hovered: { source: string; id: string | number } | undefined;
  let popup: MapLibrePopup | undefined;
  let disposePopup: (() => void) | undefined;

  const clearHover = () => {
    if (!hovered) {
      return;
    }

    map.setFeatureState({ source: hovered.source, id: hovered.id }, { [HOVER_STATE]: false });
    hovered = undefined;
  };

  const setHover = (source: string, id: string | number) => {
    if (hovered?.source === source && hovered.id === id) {
      return;
    }

    clearHover();
    hovered = { source, id };
    map.setFeatureState({ source, id }, { [HOVER_STATE]: true });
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

  const openPopup = (
    event: MapLayerMouseEvent,
    properties: Record<string, unknown> | null | undefined,
    caption: string | null,
    add?: {
      point: NewRoutePoint;
      label: string;
      addedLabel: string;
    },
  ) => {
    const name =
      typeof properties?.name === "string" ? properties.name : t("map.popup.fallbackName");
    const network = typeof properties?.network === "string" ? properties.network : null;
    const colour: unknown = properties?.colour;
    const routeColour = typeof colour === "string" ? colour : undefined;
    const content = document.createElement("div");
    const dispose = render(
      () => (
        <TrailPopup
          name={name}
          network={networkLabel(t, network)}
          caption={caption}
          marking={
            isRouteColour(routeColour)
              ? t("map.popup.marking", { colour: legendLabel(t, routeColour) })
              : null
          }
          add={
            add
              ? {
                  point: add.point,
                  route,
                  label: add.label,
                  addedLabel: add.addedLabel,
                }
              : undefined
          }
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

  map.on("mousemove", INTERACTIVE_LAYERS, (event: MapLayerMouseEvent) => {
    const feature = event.features?.[0];

    if (!feature || feature.id === undefined) {
      return;
    }

    if (!map.getCanvas().style.cursor) {
      map.getCanvas().style.cursor = "pointer";
    }

    const source =
      feature.layer?.id === TRAIL_ENDPOINTS_LAYER ? TRAIL_ENDPOINTS_SOURCE : TRAILS_SOURCE;
    setHover(source, feature.id);
  });

  map.on("mouseleave", INTERACTIVE_LAYERS, () => {
    map.getCanvas().style.cursor = "";
    clearHover();
  });

  map.on("click", INTERACTIVE_LAYERS, (event: MapLayerMouseEvent) => {
    const feature = event.features?.[0];

    if (!feature) {
      return;
    }

    const endpoint = feature.layer?.id === TRAIL_ENDPOINTS_LAYER;
    const coordinates = featureCoordinate(feature, [event.lngLat.lng, event.lngLat.lat]);
    const name =
      typeof feature.properties?.name === "string" ? feature.properties.name : t(ENDPOINT_LABEL);

    openPopup(
      event,
      feature.properties,
      endpoint ? t(ENDPOINT_LABEL) : null,
      endpoint
        ? {
            point: {
              key: `endpoint:${feature.id ?? `${coordinates[0]},${coordinates[1]}`}`,
              name,
              detail: t(ENDPOINT_LABEL),
              kind: "endpoint",
              coordinates,
            },
            label: t("route.add"),
            addedLabel: t("route.added"),
          }
        : undefined,
    );
  });

  return () => {
    closePopup();
  };
};
