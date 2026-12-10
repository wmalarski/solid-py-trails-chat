import { render } from "@solidjs/web";
import type { Map as MapLibreMap, MapLayerMouseEvent, Popup as MapLibrePopup } from "maplibre-gl";
import { Show } from "solid-js";
import type { useI18n } from "../integrations/i18n";
import type { TrailCollection } from "./data/trails";
import {
  ROUTE_COLOUR_EXPRESSION,
  TERRAIN_URL,
  isRouteColour,
  legendLabel,
  networkLabel,
} from "./trail-map-model";

type MaplibreModule = typeof import("maplibre-gl");
type Translate = ReturnType<typeof useI18n>["t"];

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
 * Adds the trail source and its casing/highlight layers. The GeoJSON source
 * can be swapped for PMTiles later without touching the layers.
 */
export const addTrailLayers = (map: MapLibreMap, data: TrailCollection, attribution: string) => {
  map.addSource("trails", {
    type: "geojson",
    data,
    attribution,
  });

  map.addLayer({
    id: "trails-casing",
    type: "line",
    source: "trails",
    layout: { "line-cap": "round", "line-join": "round" },
    paint: {
      "line-color": "#f8fafc",
      "line-opacity": 0.75,
      "line-width": ["interpolate", ["linear"], ["zoom"], 10, 4, 14, 7],
    },
  });

  map.addLayer({
    id: "trails-line",
    type: "line",
    source: "trails",
    layout: { "line-cap": "round", "line-join": "round" },
    paint: {
      "line-color": [
        "case",
        ["boolean", ["feature-state", "hover"], false],
        "#06b6d4",
        ROUTE_COLOUR_EXPRESSION,
      ],
      "line-width": [
        "interpolate",
        ["linear"],
        ["zoom"],
        10,
        ["case", ["boolean", ["feature-state", "hover"], false], 3.5, 2],
        14,
        ["case", ["boolean", ["feature-state", "hover"], false], 7.5, 5],
      ],
    },
  });
};

/** Popup contents, rendered into MapLibre's DOM rather than the app tree. */
const TrailPopup = (props: { name: string; network: string | null; marking: string | null }) => (
  <div class="flex flex-col gap-0.5 text-slate-900">
    <strong>{props.name}</strong>
    <Show when={props.network}>
      {(network) => <span class="text-xs text-slate-600">{network()}</span>}
    </Show>
    <Show when={props.marking}>
      {(marking) => <span class="text-xs text-slate-600">{marking()}</span>}
    </Show>
  </div>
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
      map.setFeatureState({ source: "trails", id: hovered }, { hover: false });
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

  map.on("mousemove", "trails-line", (event: MapLayerMouseEvent) => {
    if (!map.getCanvas().style.cursor) {
      map.getCanvas().style.cursor = "pointer";
    }

    const id = event.features?.[0]?.id;
    if (id === undefined || id === hovered) {
      return;
    }

    clearHover();
    hovered = id;
    map.setFeatureState({ source: "trails", id }, { hover: true });
  });

  map.on("mouseleave", "trails-line", () => {
    map.getCanvas().style.cursor = "";
    clearHover();
  });

  map.on("click", "trails-line", (event: MapLayerMouseEvent) => {
    const feature = event.features?.[0];
    if (!feature) {
      return;
    }

    const colour = feature.properties?.colour;
    const content = document.createElement("div");
    const dispose = render(
      () => (
        <TrailPopup
          name={String(feature.properties?.name ?? t("map.popup.fallbackName"))}
          network={networkLabel(t, feature.properties?.network)}
          marking={
            isRouteColour(colour)
              ? t("map.popup.marking", { colour: legendLabel(t, colour) })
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
