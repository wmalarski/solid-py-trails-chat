import type { Map as MapLibreMap } from "maplibre-gl";
import mapLibreWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import type { Accessor } from "solid-js";
import { createEffect, createMemo, createSignal, lazyModule } from "solid-js";

import { useChatRouteSelection } from "~/features/chat/client/chat-route-selection";
import {
  EMPTY_TRAIL_ENDPOINTS,
  trailEndpointCollection,
} from "~/features/map/client/data/trail-endpoints";
import {
  loadTrailTile,
  mergeTrailCollections,
  trailTilesForViewport,
} from "~/features/map/client/data/trails";
import {
  addPlaceLayers,
  bindPlaceInteractions,
  PLACE_LAYER_IDS,
} from "~/features/map/client/layers/trail-map-places";
import {
  addRouteLayers,
  ROUTE_LAYER_IDS,
  setRouteData,
  setRouteHover,
} from "~/features/map/client/layers/trail-map-route-layer";
import { bindRoutePointPicker } from "~/features/map/client/layers/trail-map-route-picker";
import { routeOverlayCollection } from "~/features/map/client/layers/trail-map-routes";
import { parseMapView, withMapView } from "~/features/map/client/view/trail-map-url";
import type { TrailCollection } from "~/features/map/trails";
import { useRouteWorkspace } from "~/features/route-planner/client/workspace/route-workspace-context";
import { createRoutePositionLocator } from "~/features/route-planner/route-geometry";
import { useWorkspaceTab } from "~/features/workspace/client/workspace-tab-context";
import type { HonoClient } from "~/integrations/hono-client/create-client";
import { useI18n } from "~/integrations/i18n";

import {
  addTerrainLayer,
  addTrailLayers,
  bindTrailEndpointInteractions,
  setTrailData,
  setTrailEndpointData,
  TRAIL_ENDPOINT_LAYER_IDS,
} from "./trail-map-maplibre";
import type { MapStatus, TrailLoadStatus } from "./trail-map-model";
import { STYLE_URL } from "./trail-map-model";

/**
 * Reactive primitives behind the map canvas.
 *
 * MapLibre is imperative: one object owns the canvas, sources, layers, and DOM
 * listeners. Rather than wire all of that in one effect, each primitive below
 * owns a single concern and reacts to the shared map accessor. The canvas then
 * reads as a list of intents: create the map, add layers, bind interactions,
 * mirror the route and the URL viewport, load viewport trails.
 */

/** MapLibre is a stable vendor dependency, so keep it in its own cached chunk. */
const loadMapLibre = lazyModule(() => import("maplibre-gl"));
type MaplibreModule = Awaited<ReturnType<typeof loadMapLibre>>;
const MAP_LOAD_TIMEOUT_MS = 15_000;

/** Keep enough explored tiles for a smooth pan back without unbounded memory. */
const LOADED_TILE_LIMIT = 64;

export type TrailMapInstance = {
  /** The resolved MapLibre module, for classes such as `Popup`. */
  maplibre: Accessor<MaplibreModule | undefined>;
  status: Accessor<MapStatus>;
};

/**
 * Creates the MapLibre instance and publishes it through `publishMap` once the
 * style loads, so the map view context can hand the live map to the panels and
 * to the primitives below. The `loading` timeout only reports an error; a late
 * style can still flip the map to `ready`, matching what users see when the
 * vendor tiles are slow.
 */
export const createTrailMap = (
  container: Accessor<HTMLDivElement | undefined>,
  publishMap: (map: MapLibreMap | undefined) => void,
): TrailMapInstance => {
  const maplibre = createMemo(() => loadMapLibre());
  const [instance, setInstance] = createSignal<MaplibreModule>();
  const [status, setStatus] = createSignal<MapStatus>("loading");

  createEffect(
    () => maplibre(),
    (module) => {
      let live: MapLibreMap | undefined;
      let disposed = false;

      setInstance(() => module);

      const timeout = setTimeout(() => {
        if (status() === "loading") {
          setStatus("error");
        }
      }, MAP_LOAD_TIMEOUT_MS);

      try {
        const element = container();

        if (!element) {
          throw new Error("Map container was not attached.");
        }

        const finePointer = window.matchMedia("(pointer: fine)").matches;

        // Read the URL once, at creation: a later history change must not fight
        // the user's own panning.
        const initialView = parseMapView(window.location.search);

        // Vite emits the worker as an asset; point MapLibre at it explicitly so
        // the production chunk does not look for a sibling file that Vite never
        // copied. The `?url` import resolves to the real module in dev too.
        module.setWorkerUrl(mapLibreWorkerUrl);

        const created = new module.Map({
          container: element,
          style: STYLE_URL,
          center: initialView.center,
          zoom: initialView.zoom,
          // Attribution lives in the caption below the map, so the control does
          // not cover the legend or clip when the chat column narrows the pane.
          attributionControl: false,
          // Touch users should scroll the page, not zoom the map by accident.
          scrollZoom: finePointer,
        });

        live = created;

        created.addControl(new module.NavigationControl({ visualizePitch: true }), "top-right");
        created.addControl(
          new module.ScaleControl({ unit: "metric", maxWidth: 96 }),
          "bottom-right",
        );

        created.once("load", () => {
          if (disposed) {
            return;
          }

          clearTimeout(timeout);
          setStatus("ready");
          publishMap(created);
        });
      } catch {
        setStatus("error");
      }

      return () => {
        disposed = true;
        clearTimeout(timeout);
        publishMap(undefined);
        setInstance(undefined);
        live?.remove();
      };
    },
  );

  return { maplibre: instance, status };
};

/**
 * Mirrors the settled viewport into the page's search params, so a pan or zoom
 * can be shared or reloaded. `moveend` keeps this off the drag path, and
 * `replaceState` updates the current entry instead of filling the back history.
 */
export const createTrailMapUrl = (map: Accessor<MapLibreMap | undefined>) => {
  createEffect(
    () => map(),
    (loaded) => {
      if (!loaded) {
        return undefined;
      }

      const publish = () => {
        const center = loaded.getCenter();
        const url = withMapView(new URL(window.location.href), {
          center: [center.lng, center.lat],
          zoom: loaded.getZoom(),
        });

        if (url.href !== window.location.href) {
          window.history.replaceState(window.history.state, "", url);
        }
      };

      loaded.on("moveend", publish);

      return () => loaded.off("moveend", publish);
    },
  );
};

/** Adds the basemap decoration, trail data, places, and route planners' layers. */
export const createTrailMapLayers = (map: Accessor<MapLibreMap | undefined>) => {
  const { t } = useI18n();

  createEffect(
    () => map(),
    (loaded) => {
      if (!loaded) {
        return;
      }

      addTerrainLayer(loaded);
      addTrailLayers(loaded, t("map.attribution"));
      addPlaceLayers(loaded);
      addRouteLayers(loaded);
    },
  );
};

/** Binds hover and click popups for the trail endpoints, places, and bare map points. */
export const createTrailMapInteractions = (options: {
  map: Accessor<MapLibreMap | undefined>;
  maplibre: Accessor<MaplibreModule | undefined>;
}) => {
  const { t } = useI18n();
  const workspace = useRouteWorkspace();
  const { tab, setTab } = useWorkspaceTab();
  const route = {
    addPoint: (
      point: Parameters<typeof workspace.addPoint>[0],
      placement?: Parameters<typeof workspace.addPoint>[1],
    ) => {
      workspace.addPoint(point, placement);
      setTab("planner");
    },
    hasPoint: (key: string) => workspace.hasPoint(key),
    canAdd: () => tab() === "planner",
  };

  createEffect(
    () => ({ map: options.map(), maplibre: options.maplibre() }),
    ({ map, maplibre }) => {
      if (!map || !maplibre) {
        return undefined;
      }

      const stopEndpoints = bindTrailEndpointInteractions(map, maplibre, t, route);
      const stopPlaces = bindPlaceInteractions(map, maplibre, t, route);
      const stopRoutePicker = bindRoutePointPicker(map, maplibre, t, {
        route,
        interactiveLayers: [...PLACE_LAYER_IDS, ...TRAIL_ENDPOINT_LAYER_IDS, ...ROUTE_LAYER_IDS],
      });

      return () => {
        stopEndpoints();
        stopPlaces();
        stopRoutePicker();
      };
    },
  );
};

/** Mirrors the routes owned by the active workspace tab into the map source. */
export const createTrailRouteData = (map: Accessor<MapLibreMap | undefined>) => {
  const workspace = useRouteWorkspace();
  const chatRoutes = useChatRouteSelection();
  const { tab } = useWorkspaceTab();

  createEffect(
    () => ({
      map: map(),
      collection: routeOverlayCollection({
        tab,
        draftPoints: () => workspace.draft.points,
        draftGeometry: () => workspace.draft.geometry,
        chatRoutes: chatRoutes.selected,
        libraryRoutes: workspace.routes,
      }),
    }),
    (state) => {
      if (state.map) {
        setRouteData(state.map, state.collection);
      }
    },
  );
};

/** Mirrors the elevation-chart hover position onto the draft route as a map marker. */
export const createTrailRouteHover = (map: Accessor<MapLibreMap | undefined>) => {
  const workspace = useRouteWorkspace();
  const { tab } = useWorkspaceTab();
  const locate = createMemo(() => {
    const geometry = workspace.draft.geometry;

    return geometry
      ? createRoutePositionLocator(geometry.coordinates, geometry.distanceMeters)
      : null;
  });

  createEffect(
    () => {
      const loaded = map();
      const distance = tab() === "planner" ? workspace.profileHover() : null;
      const position = distance === null ? null : (locate()?.(distance) ?? null);
      const coordinates: [number, number] | null = position ? [position[0], position[1]] : null;

      return { map: loaded, coordinates };
    },
    (state) => {
      if (state.map) {
        setRouteHover(state.map, state.coordinates);
      }
    },
  );
};

export type TrailViewportState = {
  trailStatus: Accessor<TrailLoadStatus>;
  routeCount: Accessor<number>;
};

/**
 * Loads the trails for the current viewport and keeps the source in sync on
 * every `moveend`. Tiles are cached by key, touched on each visit so eviction
 * drops the least recently seen ones, and merged before they reach the map.
 */
export const createTrailViewport = (options: {
  map: Accessor<MapLibreMap | undefined>;
  client: HonoClient;
}): TrailViewportState => {
  const [trailStatus, setTrailStatus] = createSignal<TrailLoadStatus>("idle");
  const [routeCount, setRouteCount] = createSignal(0);

  createEffect(
    () => options.map(),
    (map) => {
      if (!map) {
        return undefined;
      }

      let disposed = false;
      let refreshId = 0;
      const loadedTiles = new Map<string, TrailCollection>();
      let visibleTileKeys = new Set<string>();

      const loadViewport = async () => {
        if (disposed) {
          return;
        }

        refreshId += 1;
        const currentRefresh = refreshId;
        const bounds = map.getBounds();
        const viewport = {
          west: bounds.getWest(),
          south: bounds.getSouth(),
          east: bounds.getEast(),
          north: bounds.getNorth(),
        };
        const tiles = trailTilesForViewport(viewport, map.getZoom());

        if (tiles.length === 0) {
          setTrailEndpointData(map, EMPTY_TRAIL_ENDPOINTS);
          setTrailStatus(routeCount() > 0 ? "ready" : "idle");
          return;
        }

        visibleTileKeys = new Set(tiles.map((tile) => tile.key));

        // Touch visible tiles so eviction drops the least recently seen ones
        // first. Deleting a tile that is still on screen would blank its
        // trails until the next move reloaded it from IndexedDB.
        for (const key of visibleTileKeys) {
          const collection = loadedTiles.get(key);

          if (collection !== undefined) {
            loadedTiles.delete(key);
            loadedTiles.set(key, collection);
          }
        }

        const missing = tiles.filter((tile) => !loadedTiles.has(tile.key));

        if (missing.length === 0) {
          const merged = mergeTrailCollections(loadedTiles.values());

          setTrailEndpointData(map, trailEndpointCollection(merged, viewport));
          setTrailStatus("ready");
          return;
        }

        setTrailStatus("loading");

        const results = await Promise.allSettled(
          missing.map(async (tile) => {
            const collection = await loadTrailTile(options.client, tile);

            if (disposed) {
              return;
            }

            loadedTiles.set(tile.key, collection);

            // Bound the in-memory union; evicted tiles still live in IndexedDB.
            // Tiles for the current viewport are never evicted, so the merge
            // below always covers everything on screen.
            for (const key of loadedTiles.keys()) {
              if (loadedTiles.size <= LOADED_TILE_LIMIT) {
                break;
              }

              if (!visibleTileKeys.has(key)) {
                loadedTiles.delete(key);
              }
            }

            const merged = mergeTrailCollections(loadedTiles.values());

            setTrailData(map, merged);
            setRouteCount(merged.features.length);
          }),
        );

        if (disposed || currentRefresh !== refreshId) {
          return;
        }

        const merged = mergeTrailCollections(loadedTiles.values());
        setTrailEndpointData(map, trailEndpointCollection(merged, viewport));

        const failed = results.some((result) => result.status === "rejected");
        setTrailStatus(failed && routeCount() === 0 ? "error" : "ready");
      };

      const handleMoveEnd = () => {
        void loadViewport();
      };

      map.on("moveend", handleMoveEnd);
      void loadViewport();

      return () => {
        disposed = true;
        map.off("moveend", handleMoveEnd);
      };
    },
  );

  return { trailStatus, routeCount };
};
