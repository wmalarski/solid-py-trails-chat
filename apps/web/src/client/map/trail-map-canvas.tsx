import type { Map as MapLibreMap } from "maplibre-gl";
import mapLibreWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import { Show, createEffect, createMemo, createSignal, lazyModule, onCleanup } from "solid-js";
import { useI18n } from "../integrations/i18n";
import { addTerrainLayer, addTrailLayers, bindTrailInteractions } from "./trail-map-maplibre";
import {
  INITIAL_CENTER,
  type MapStatus,
  STYLE_URL,
  TRAILS_URL,
  type TrailCollection,
  trailBounds,
} from "./trail-map-model";
import { TrailMapLegend, TrailMapStatus } from "./trail-map-ui";

/** MapLibre is a stable vendor dependency, so keep it in its own cached chunk. */
const loadMapLibre = lazyModule(() => import("maplibre-gl"));
const TRAILS_TIMEOUT_MS = 15_000;
const MAP_LOAD_TIMEOUT_MS = 15_000;

/** Loads the demo collection, aborting on unmount or when the request stalls. */
const loadTrails = async (): Promise<TrailCollection> => {
  const controller = new AbortController();
  onCleanup(() => controller.abort());

  const response = await fetch(TRAILS_URL, {
    signal: AbortSignal.any([controller.signal, AbortSignal.timeout(TRAILS_TIMEOUT_MS)]),
  });

  if (!response.ok) {
    throw new Error(`Trail data request failed (${response.status}).`);
  }

  return response.json() as Promise<TrailCollection>;
};

/**
 * The map pane. It owns the two independent async resources and creates the
 * imperative MapLibre instance once both have settled. The parent renders it
 * behind `<Errored>` and `<Loading>`, so the canvas itself stays synchronous.
 */
export default function TrailMapCanvas() {
  const { t } = useI18n();
  const maplibre = createMemo(() => loadMapLibre());
  const trails = createMemo(() => loadTrails());
  const routeCount = createMemo(() => trails().features.length);
  const [status, setStatus] = createSignal<MapStatus>("loading");

  let container: HTMLDivElement | undefined;

  // The compute phase reads the async values, so the effect is held until the
  // Loading boundary has both; the apply phase owns the imperative map.
  createEffect(
    () => ({ maplibre: maplibre(), data: trails() }),
    ({ maplibre: instance, data: collection }) => {
      let map: MapLibreMap | undefined;
      let stopInteractions: (() => void) | undefined;
      let timeout: ReturnType<typeof setTimeout> | undefined;

      const fail = () => {
        setStatus("error");
      };

      timeout = setTimeout(() => {
        if (status() === "loading") {
          fail();
        }
      }, MAP_LOAD_TIMEOUT_MS);

      try {
        if (!container) {
          throw new Error("Map container was not attached.");
        }

        const finePointer = window.matchMedia("(pointer: fine)").matches;

        // Vite emits the worker as an asset; point MapLibre at it explicitly so
        // the production chunk does not look for a sibling file that Vite never
        // copied. The `?url` import resolves to the real module in dev too.
        instance.setWorkerUrl(mapLibreWorkerUrl);

        map = new instance.Map({
          container,
          style: STYLE_URL,
          center: INITIAL_CENTER,
          zoom: 12.2,
          // Attribution lives in the caption below the map, so the control does
          // not cover the legend or clip when the chat column narrows the pane.
          attributionControl: false,
          // Touch users should scroll the page, not zoom the map by accident.
          scrollZoom: finePointer,
        });

        map.addControl(new instance.NavigationControl({ visualizePitch: true }), "top-right");
        map.addControl(new instance.ScaleControl({ unit: "metric", maxWidth: 96 }), "bottom-right");

        map.once("load", () => {
          if (!map) {
            return;
          }

          const loaded = map;

          addTerrainLayer(loaded);
          addTrailLayers(loaded, collection, t("map.attribution"));
          stopInteractions = bindTrailInteractions(loaded, instance, t);

          const bounds = trailBounds(collection);
          if (bounds) {
            loaded.fitBounds(bounds, {
              padding: { top: 72, right: 48, bottom: 64, left: 48 },
              maxZoom: 14,
              duration: 0,
            });
          }

          if (timeout) {
            clearTimeout(timeout);
          }
          setStatus("ready");
        });
      } catch {
        fail();
      }

      return () => {
        if (timeout) {
          clearTimeout(timeout);
        }
        stopInteractions?.();
        map?.remove();
      };
    },
  );

  return (
    <>
      {/* Reading the async count in render lets the enclosing boundaries see a
          failed trail request; an effect-only read never reaches `Errored`. */}
      <div
        ref={(element) => {
          container = element;
        }}
        class="h-full w-full"
        data-route-count={routeCount()}
      />

      <TrailMapStatus status={status()} />

      <Show when={status() === "ready" && routeCount() > 0}>
        <TrailMapLegend routeCount={routeCount()} />
      </Show>
    </>
  );
}
