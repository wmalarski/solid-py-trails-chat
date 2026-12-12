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
import type { useI18n } from "~/integrations/i18n";

import {
  isRouteColour,
  legendLabel,
  networkLabel,
  ROUTE_COLOUR_EXPRESSION,
  TERRAIN_URL,
} from "./trail-map-model";

type MaplibreModule = { Popup: new (options?: PopupOptions) => MapLibrePopup };
type Translate = ReturnType<typeof useI18n>["t"];

const TRAILS_SOURCE = "trails";
const TRAILS_LAYER = "trails-line";
const HOVER_STATE = "hover";
const FEATURE_STATE = "feature-state";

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
};

/** Replaces the trail source data as viewport tiles arrive. */
export const setTrailData = (map: MapLibreMap, data: TrailCollection) => {
  const source = map.getSource<GeoJSONSource>(TRAILS_SOURCE);

  void source?.setData(data);
};

/** Popup contents, rendered into MapLibre's DOM rather than the app tree. */
const TrailPopup = (props: { name: string; network: string | null; marking: string | null }) => (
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
    <Show when={props.marking}>
      {(marking) => <CardDescription class="text-xs">{marking()}</CardDescription>}
    </Show>
  </Card>
);

/**
 * Wires hover highlighting and the click popup onto the trail line layer.
 * Returns a disposer for the popup's Solid tree; call it before the map is
 * removed.
 */
export const bindTrailInteractions = (map: MapLibreMap, maplibre: MaplibreModule, t: Translate) => {
  let hovered: string | number | undefined;
  let popup: MapLibrePopup | undefined;
  let disposePopup: (() => void) | undefined;

  const clearHover = () => {
    if (hovered !== undefined) {
      map.setFeatureState({ source: TRAILS_SOURCE, id: hovered }, { [HOVER_STATE]: false });
      hovered = undefined;
    }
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

  map.on("mousemove", TRAILS_LAYER, (event: MapLayerMouseEvent) => {
    if (!map.getCanvas().style.cursor) {
      map.getCanvas().style.cursor = "pointer";
    }

    const id = event.features?.[0]?.id;
    if (id === undefined || id === hovered) {
      return;
    }

    clearHover();
    hovered = id;
    map.setFeatureState({ source: TRAILS_SOURCE, id }, { [HOVER_STATE]: true });
  });

  map.on("mouseleave", TRAILS_LAYER, () => {
    map.getCanvas().style.cursor = "";
    clearHover();
  });

  map.on("click", TRAILS_LAYER, (event: MapLayerMouseEvent) => {
    const feature = event.features?.[0];
    if (!feature) {
      return;
    }

    const properties = feature.properties;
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
          marking={
            isRouteColour(routeColour)
              ? t("map.popup.marking", { colour: legendLabel(t, routeColour) })
              : null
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
  });

  return () => {
    closePopup();
  };
};
