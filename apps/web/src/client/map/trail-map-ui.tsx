import { cn } from "@app/ui/cn";
import { For, Show } from "solid-js";
import { useI18n } from "../integrations/i18n";
import { LEGEND_SWATCHES, type MapStatus, ROUTE_COLOURS, legendLabel } from "./trail-map-model";

/** Title card pinned over the top-left corner of the map canvas. */
export const TrailMapHeader = () => {
  const { t } = useI18n();

  return (
    <div class="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-3">
      <div class="max-w-64 rounded-lg border border-border/60 bg-background/85 px-3 py-2 shadow-sm backdrop-blur">
        <p class="text-sm font-medium">{t("map.title")}</p>
        <p class="text-xs text-muted-foreground">{t("map.description")}</p>
      </div>
    </div>
  );
};

/** Blocks the map until MapLibre and the trail data have both arrived. */
export const TrailMapStatus = (props: { status: MapStatus }) => {
  const { t } = useI18n();

  return (
    <Show when={props.status !== "ready"}>
      <div
        class="absolute inset-0 grid place-items-center bg-background/70 backdrop-blur-sm"
        aria-live="polite"
      >
        <p class="text-sm text-muted-foreground">
          {props.status === "error" ? t("map.error") : t("map.loading")}
        </p>
      </div>
    </Show>
  );
};

/** Route-marking key, shown once the map has loaded and has routes to show. */
export const TrailMapLegend = (props: { routeCount: number }) => {
  const { t } = useI18n();

  return (
    <div class="pointer-events-none absolute bottom-3 left-3 rounded-lg border border-border/60 bg-background/85 px-2 py-1.5 shadow-sm backdrop-blur sm:px-3 sm:py-2">
      <p class="hidden text-[0.65rem] font-medium tracking-wider text-muted-foreground uppercase sm:block">
        {t("map.legend.title")}
      </p>
      <div class="flex flex-wrap items-center gap-x-2 gap-y-1 sm:mt-1 sm:gap-x-3">
        <For each={ROUTE_COLOURS}>
          {(colour) => {
            const label = () => legendLabel(t, colour);

            return (
              <span class="flex items-center gap-1.5 text-xs" title={label()} aria-label={label()}>
                <span class={cn("size-2.5 rounded-full", LEGEND_SWATCHES[colour])} />
                <span class="hidden sm:inline">{label()}</span>
              </span>
            );
          }}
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
        {t("map.routes", { count: props.routeCount })}
      </p>
    </div>
  );
};

/** Attribution caption for the data and tiles behind the map. */
export const TrailMapFooter = () => (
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
);
