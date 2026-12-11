import type { Map as MapLibreMap } from "maplibre-gl";
import mapLibreWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import { Show, createEffect, createMemo, createSignal, lazyModule } from "solid-js";
import type { TrailCollection } from "../../../shared/trails";
import { useI18n } from "../../../integrations/i18n";
import { useHonoClientContext } from "../../../integrations/hono-client/hono-client-context";
import { loadTrailTile, mergeTrailCollections, trailTilesForViewport } from "./data/trails";
import {
  addTerrainLayer,
  addTrailLayers,
  bindTrailInteractions,
  setTrailData,
} from "./trail-map-maplibre";
import { INITIAL_CENTER, type MapStatus, STYLE_URL, type TrailLoadStatus } from "./trail-map-model";
import { TrailMapLegend, TrailMapStatus, TrailMapTrailStatus } from "./trail-map-ui";

/** MapLibre is a stable vendor dependency, so keep it in its own cached chunk. */
const loadMapLibre = lazyModule(() => import("maplibre-gl"));
const MAP_LOAD_TIMEOUT_MS = 15_000;

/** Keep enough explored tiles for a smooth pan back without unbounded memory. */
const LOADED_TILE_LIMIT = 64;

/**
 * The map pane. It owns the MapLibre instance and the viewport trail loader:
 * the map appears as soon as MapLibre is ready, then every `moveend` fills in
 * neighbouring tiles from IndexedDB or the gateway.
 */
export default function TrailMapCanvas() {
  const { t } = useI18n();
  const honoClient = useHonoClientContext();
  const maplibre = createMemo(() => loadMapLibre());
  const [status, setStatus] = createSignal<MapStatus>("loading");
  const [trailStatus, setTrailStatus] = createSignal<TrailLoadStatus>("idle");
  const [routeCount, setRouteCount] = createSignal(0);

  let container: HTMLDivElement | undefined;

  // The compute phase reads the lazy MapLibre promise, so the effect is held
  // until the Loading boundary has it; the apply phase owns the imperative map.
  createEffect(
    () => maplibre(),
    (instance) => {
      let map: MapLibreMap | undefined;
      let stopInteractions: (() => void) | undefined;
      let timeout: ReturnType<typeof setTimeout> | undefined;
      let disposed = false;
      let refreshId = 0;

      const loadedTiles = new Map<string, TrailCollection>();

      const loadViewport = async () => {
        if (!map || disposed) {
          return;
        }

        const currentRefresh = ++refreshId;
        const bounds = map.getBounds();
        const tiles = trailTilesForViewport(
          {
            west: bounds.getWest(),
            south: bounds.getSouth(),
            east: bounds.getEast(),
            north: bounds.getNorth(),
          },
          map.getZoom(),
        );

        if (tiles.length === 0) {
          setTrailStatus(routeCount() > 0 ? "ready" : "idle");
          return;
        }

        const missing = tiles.filter((tile) => !loadedTiles.has(tile.key));

        if (missing.length === 0) {
          setTrailStatus("ready");
          return;
        }

        setTrailStatus("loading");

        const results = await Promise.allSettled(
          missing.map(async (tile) => {
            const collection = await loadTrailTile(honoClient, tile);

            if (disposed || !map) {
              return;
            }

            loadedTiles.set(tile.key, collection);

            // Bound the in-memory union; evicted tiles still live in IndexedDB.
            for (const key of loadedTiles.keys()) {
              if (loadedTiles.size <= LOADED_TILE_LIMIT) {
                break;
              }

              loadedTiles.delete(key);
            }

            const merged = mergeTrailCollections(loadedTiles.values());

            setTrailData(map, merged);
            setRouteCount(merged.features.length);
          }),
        );

        if (disposed || currentRefresh !== refreshId) {
          return;
        }

        const failed = results.some((result) => result.status === "rejected");
        setTrailStatus(failed && routeCount() === 0 ? "error" : "ready");
      };

      const handleMoveEnd = () => {
        void loadViewport();
      };

      const handleMapLoad = () => {
        if (!map || disposed) {
          return;
        }

        const loaded = map;

        addTerrainLayer(loaded);
        addTrailLayers(loaded, t("map.attribution"));
        stopInteractions = bindTrailInteractions(loaded, instance, t);

        if (timeout) {
          clearTimeout(timeout);
        }
        setStatus("ready");
        void loadViewport();
      };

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

        map.once("load", handleMapLoad);

        map.on("moveend", handleMoveEnd);
      } catch {
        fail();
      }

      return () => {
        disposed = true;
        if (timeout) {
          clearTimeout(timeout);
        }
        map?.off("moveend", handleMoveEnd);
        stopInteractions?.();
        map?.remove();
      };
    },
  );

  return (
    <>
      {/* The attribute makes the loaded route count visible to e2e and diagnostics. */}
      <div
        ref={(element) => {
          container = element;
        }}
        class="h-full w-full"
        data-route-count={routeCount()}
      />

      <TrailMapStatus status={status()} />

      <TrailMapTrailStatus status={trailStatus()} routeCount={routeCount()} />

      <Show when={status() === "ready" && routeCount() > 0}>
        <TrailMapLegend routeCount={routeCount()} />
      </Show>
    </>
  );
}
