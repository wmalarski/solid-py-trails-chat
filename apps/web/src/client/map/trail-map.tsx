import { cn } from "@app/ui/cn";
import type {
  ExpressionSpecification,
  Map as MapLibreMap,
  MapLayerMouseEvent,
  Popup,
} from "maplibre-gl";
import mapLibreWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import { For, Show, createSignal, onSettled } from "solid-js";
import { useI18n } from "../integrations/i18n";

/** Demo extract committed under `public/data`; replace with the regional PMTiles pipeline. */
const TRAILS_URL = "/data/trails-demo.geojson";
const STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";
const TERRAIN_URL = "https://tiles.mapterhorn.com/tilejson.json";
const INITIAL_CENTER: [number, number] = [19.885, 49.265];

const ROUTE_COLOURS = ["red", "blue", "green", "yellow", "black"] as const;
type RouteColour = (typeof ROUTE_COLOURS)[number];

const ROUTE_COLOUR_EXPRESSION: ExpressionSpecification = [
  "match",
  ["get", "colour"],
  "red",
  "#ef4444",
  "blue",
  "#3b82f6",
  "green",
  "#22c55e",
  "yellow",
  "#facc15",
  "black",
  "#0f172a",
  "#c084fc",
];

const LEGEND_SWATCHES: Record<RouteColour, string> = {
  red: "bg-red-500",
  blue: "bg-blue-500",
  green: "bg-green-500",
  yellow: "bg-yellow-400",
  black: "bg-slate-900 ring-1 ring-slate-400",
};

type TrailFeature = {
  type: "Feature";
  id: number;
  properties: {
    name?: string | null;
    network?: string | null;
    colour?: string | null;
    osmcSymbol?: string | null;
    distanceKm?: string | null;
  };
  geometry: {
    type: "MultiLineString";
    coordinates: [number, number][][];
  };
};

type TrailCollection = {
  type: "FeatureCollection";
  features: TrailFeature[];
};

type MapStatus = "loading" | "ready" | "error";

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

  const legendLabel = (colour: RouteColour) => {
    switch (colour) {
      case "red":
        return t("map.legend.red");
      case "blue":
        return t("map.legend.blue");
      case "green":
        return t("map.legend.green");
      case "yellow":
        return t("map.legend.yellow");
      case "black":
        return t("map.legend.black");
    }
  };

  const networkLabel = (network: string | null | undefined) => {
    switch (network) {
      case "lwn":
        return t("map.network.local");
      case "rwn":
        return t("map.network.regional");
      case "nwn":
        return t("map.network.national");
      case "iwn":
        return t("map.network.international");
      default:
        return null;
    }
  };

  onSettled(() => {
    let cancelled = false;
    let map: MapLibreMap | undefined;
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

          instance.addSource("terrain-dem", {
            type: "raster-dem",
            url: TERRAIN_URL,
            tileSize: 512,
            encoding: "terrarium",
            attribution: "Terrain © Mapterhorn",
          });

          // Insert the hillshade below basemap roads and labels; appending it
          // would wash out the very detail the map is for.
          const hillshadeBefore = instance
            .getStyle()
            .layers.find((layer) => layer.type === "line" || layer.type === "symbol")?.id;

          instance.addLayer(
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

          instance.addSource("trails", {
            type: "geojson",
            data,
            attribution: t("map.attribution"),
          });

          instance.addLayer({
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

          instance.addLayer({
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

          let hovered: string | number | undefined;
          let popup: Popup | undefined;

          const clearHover = () => {
            if (hovered !== undefined) {
              instance.setFeatureState({ source: "trails", id: hovered }, { hover: false });
              hovered = undefined;
            }
          };

          instance.on("mousemove", "trails-line", (event: MapLayerMouseEvent) => {
            if (!instance.getCanvas().style.cursor) {
              instance.getCanvas().style.cursor = "pointer";
            }

            const id = event.features?.[0]?.id;
            if (id === undefined || id === hovered) {
              return;
            }

            clearHover();
            hovered = id;
            instance.setFeatureState({ source: "trails", id }, { hover: true });
          });

          instance.on("mouseleave", "trails-line", () => {
            instance.getCanvas().style.cursor = "";
            clearHover();
          });

          instance.on("click", "trails-line", (event: MapLayerMouseEvent) => {
            const feature = event.features?.[0];
            if (!feature) {
              return;
            }

            const colour = String(feature.properties?.colour ?? "");
            const content = document.createElement("div");
            content.style.cssText =
              "display:flex;flex-direction:column;gap:2px;color:#0f172a;font:inherit";

            const name = document.createElement("strong");
            name.textContent = String(feature.properties?.name ?? t("map.popup.fallbackName"));
            content.appendChild(name);

            const network = networkLabel(feature.properties?.network);
            if (network) {
              const meta = document.createElement("span");
              meta.style.cssText = "font-size:12px;color:#475569";
              meta.textContent = network;
              content.appendChild(meta);
            }

            if (colour && ROUTE_COLOURS.includes(colour as RouteColour)) {
              const mark = document.createElement("span");
              mark.style.cssText = "font-size:12px;color:#475569";
              mark.textContent = t("map.popup.marking", {
                colour: legendLabel(colour as RouteColour),
              });
              content.appendChild(mark);
            }

            popup?.remove();
            popup = new maplibre.Popup({ closeButton: true, offset: 10, maxWidth: "260px" })
              .setLngLat(event.lngLat)
              .setDOMContent(content)
              .addTo(instance);
          });

          const bounds = new maplibre.LngLatBounds();
          for (const feature of data.features) {
            for (const line of feature.geometry.coordinates) {
              for (const point of line) {
                bounds.extend(point);
              }
            }
          }

          if (!bounds.isEmpty()) {
            instance.fitBounds(bounds, {
              padding: { top: 72, right: 48, bottom: 64, left: 48 },
              maxZoom: 14,
              duration: 0,
            });
          }

          // The GeoJSON source can be swapped for PMTiles later without touching the layers.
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

        <div class="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-3">
          <div class="max-w-64 rounded-lg border border-border/60 bg-background/85 px-3 py-2 shadow-sm backdrop-blur">
            <p class="text-sm font-medium">{t("map.title")}</p>
            <p class="text-xs text-muted-foreground">{t("map.description")}</p>
          </div>
        </div>

        <Show when={status() !== "ready"}>
          <div
            class="absolute inset-0 grid place-items-center bg-background/70 backdrop-blur-sm"
            aria-live="polite"
          >
            <p class="text-sm text-muted-foreground">
              {status() === "error" ? t("map.error") : t("map.loading")}
            </p>
          </div>
        </Show>

        <Show when={status() === "ready" && routeCount() > 0}>
          <div class="pointer-events-none absolute bottom-3 left-3 rounded-lg border border-border/60 bg-background/85 px-2 py-1.5 shadow-sm backdrop-blur sm:px-3 sm:py-2">
            <p class="hidden text-[0.65rem] font-medium tracking-wider text-muted-foreground uppercase sm:block">
              {t("map.legend.title")}
            </p>
            <div class="flex flex-wrap items-center gap-x-2 gap-y-1 sm:mt-1 sm:gap-x-3">
              <For each={ROUTE_COLOURS}>
                {(colour) => (
                  <span
                    class="flex items-center gap-1.5 text-xs"
                    title={legendLabel(colour)}
                    aria-label={legendLabel(colour)}
                  >
                    <span class={cn("size-2.5 rounded-full", LEGEND_SWATCHES[colour])} />
                    <span class="hidden sm:inline">{legendLabel(colour)}</span>
                  </span>
                )}
              </For>
              <span
                class="flex items-center gap-1.5 text-xs"
                title={t("map.legend.unmarked")}
                aria-label={t("map.legend.unmarked")}
              >
                <span class="size-2.5 rounded-full bg-[#c084fc]" />
                <span class="hidden sm:inline">{t("map.legend.unmarked")}</span>
              </span>
            </div>
            <p class="mt-1 hidden text-[0.65rem] text-muted-foreground sm:block">
              {t("map.routes", { count: routeCount() })}
            </p>
          </div>
        </Show>
      </div>

      <p class="shrink-0 px-1 text-xs leading-relaxed text-muted-foreground">
        Data ©{" "}
        <a
          class="underline underline-offset-2 hover:text-foreground"
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noreferrer"
        >
          OpenStreetMap contributors
        </a>{" "}
        · Basemap{" "}
        <a
          class="underline underline-offset-2 hover:text-foreground"
          href="https://openfreemap.org"
          target="_blank"
          rel="noreferrer"
        >
          OpenFreeMap
        </a>{" "}
        (©{" "}
        <a
          class="underline underline-offset-2 hover:text-foreground"
          href="https://www.openmaptiles.org"
          target="_blank"
          rel="noreferrer"
        >
          OpenMapTiles
        </a>
        ) · Terrain ©{" "}
        <a
          class="underline underline-offset-2 hover:text-foreground"
          href="https://mapterhorn.com/attribution"
          target="_blank"
          rel="noreferrer"
        >
          Mapterhorn
        </a>
      </p>
    </div>
  );
};
