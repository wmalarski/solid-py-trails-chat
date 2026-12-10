import { cn } from "@app/ui/cn";
import type { Map as MapLibreMap } from "maplibre-gl";
import mapLibreWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import { Show, createSignal, onSettled } from "solid-js";
import { useI18n } from "../integrations/i18n";
import { addTerrainLayer, addTrailLayers, bindTrailInteractions } from "./trail-map-maplibre";
import {
  INITIAL_CENTER,
  type MapStatus,
  STYLE_URL,
  type TrailCollection,
  TRAILS_URL,
  trailBounds,
} from "./trail-map-model";
import { TrailMapFooter, TrailMapHeader, TrailMapLegend, TrailMapStatus } from "./trail-map-ui";

/**
 * MapLibre is imported in `onSettled`, so the chat renders without waiting for
 * the ~300 KB gzipped map bundle. The imperative instance lives outside the
 * reactive graph and is torn down by the cleanup returned from `onSettled`.
 */
export const TrailMap = (props: { class?: string }) => {
  const { t } = useI18n();
  const [status, setStatus] = createSignal<MapStatus>("loading");
  const [routeCount, setRouteCount] = createSignal(0);

  let container: HTMLDivElement | undefined;

  onSettled(() => {
    let cancelled = false;
    let map: MapLibreMap | undefined;
    let stopInteractions: (() => void) | undefined;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const request = new AbortController();

    const fail = () => {
      if (!cancelled) {
        setStatus("error");
      }
    };

    timeout = setTimeout(() => {
      if (status() === "loading") {
        fail();
      }
    }, 15_000);

    void (async () => {
      try {
        const [maplibre, data] = await Promise.all([
          import("maplibre-gl"),
          fetch(TRAILS_URL, { signal: request.signal }).then((response) => {
            if (!response.ok) {
              throw new Error(`Trail data request failed (${response.status}).`);
            }
            return response.json() as Promise<TrailCollection>;
          }),
        ]);

        if (cancelled || !container) {
          return;
        }

        const finePointer = window.matchMedia("(pointer: fine)").matches;

        // Vite emits the worker as an asset; point MapLibre at it explicitly so
        // the production chunk does not look for a sibling file that Vite never
        // copied. The `?url` import resolves to the real module in dev too.
        maplibre.setWorkerUrl(mapLibreWorkerUrl);

        map = new maplibre.Map({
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

        map.addControl(new maplibre.NavigationControl({ visualizePitch: true }), "top-right");
        map.addControl(new maplibre.ScaleControl({ unit: "metric", maxWidth: 96 }), "bottom-right");

        map.once("load", () => {
          if (!map || cancelled) {
            return;
          }

          const instance = map;

          addTerrainLayer(instance);
          addTrailLayers(instance, data, t("map.attribution"));
          stopInteractions = bindTrailInteractions(instance, maplibre, t);

          const bounds = trailBounds(data);
          if (bounds) {
            instance.fitBounds(bounds, {
              padding: { top: 72, right: 48, bottom: 64, left: 48 },
              maxZoom: 14,
              duration: 0,
            });
          }

          setRouteCount(data.features.length);

          if (timeout) {
            clearTimeout(timeout);
          }
          setStatus("ready");
        });
      } catch {
        fail();
      }
    })();

    return () => {
      cancelled = true;
      request.abort();
      if (timeout) {
        clearTimeout(timeout);
      }
      stopInteractions?.();
      map?.remove();
    };
  });

  return (
    <div class={cn("flex h-full w-full flex-col gap-2", props.class)}>
      <div
        class="relative min-h-0 flex-1 overflow-hidden rounded-xl border border-border bg-muted"
        role="region"
        aria-label={t("map.title")}
      >
        <div
          ref={(element) => {
            container = element;
          }}
          class="h-full w-full"
        />

        <TrailMapHeader />

        <TrailMapStatus status={status()} />

        <Show when={status() === "ready" && routeCount() > 0}>
          <TrailMapLegend routeCount={routeCount()} />
        </Show>
      </div>

      <TrailMapFooter />
    </div>
  );
};
