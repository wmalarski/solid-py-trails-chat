import { Alert, AlertDescription, AlertTitle } from "@app/ui/alert";
import { Badge } from "@app/ui/badge";
import { Button } from "@app/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@app/ui/card";
import { cn } from "@app/ui/cn";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@app/ui/collapsible";
import { ChevronDown } from "@app/ui/icons";
import { Separator } from "@app/ui/separator";
import { Spinner } from "@app/ui/spinner";
import { For, Show } from "solid-js";

import { useI18n } from "~/integrations/i18n";

import type { MapStatus, TrailLoadStatus } from "./maplibre/trail-map-model";
import {
  LEGEND_SWATCHES,
  legendLabel,
  MARKER_STYLES,
  ROUTE_COLOURS,
  TRAIL_ENDPOINT_STYLE,
} from "./maplibre/trail-map-model";

const MARKER_LEGEND = [
  { label: "map.legend.peak", swatch: MARKER_STYLES.peak.swatch },
  { label: "map.legend.pass", swatch: MARKER_STYLES.saddle.swatch },
  { label: "map.legend.volcano", swatch: MARKER_STYLES.volcano.swatch },
  { label: "map.legend.viewpoint", swatch: MARKER_STYLES.viewpoint.swatch },
  { label: "map.legend.hut", swatch: MARKER_STYLES.alpine_hut.swatch },
  { label: "map.legend.wildHut", swatch: MARKER_STYLES.wilderness_hut.swatch },
  { label: "map.legend.endpoint", swatch: TRAIL_ENDPOINT_STYLE.swatch },
] as const;

/** Title card pinned over the top-left corner of the map canvas. */
export const TrailMapHeader = () => {
  const { t } = useI18n();

  return (
    <div class="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-3">
      <Card
        size="sm"
        class="w-64 max-w-full gap-1 bg-card/85 py-2 shadow-sm ring-border/60 backdrop-blur"
      >
        <CardHeader class="px-3">
          <CardTitle class="text-sm">{t("map.title")}</CardTitle>
          <CardDescription class="text-xs">{t("map.description")}</CardDescription>
        </CardHeader>
      </Card>
    </div>
  );
};

/** Blocks the map until MapLibre has loaded; trail tiles load underneath. */
export const TrailMapStatus = (props: { status: MapStatus }) => {
  const { t } = useI18n();

  return (
    <Show when={props.status !== "ready"}>
      <div
        class="absolute inset-0 grid place-items-center bg-background/70 p-6 backdrop-blur-sm"
        aria-live="polite"
      >
        <Show
          when={props.status === "error"}
          fallback={
            <Card size="sm" class="flex-row items-center gap-2 py-3 shadow-sm">
              <CardContent class="flex items-center gap-2 text-sm text-muted-foreground">
                <Spinner class="size-4" />
                <span>{t("map.loading")}</span>
              </CardContent>
            </Card>
          }
        >
          <Alert variant="destructive" class="max-w-md shadow-sm">
            <AlertTitle>{t("map.error.title")}</AlertTitle>
            <AlertDescription>{t("map.error.fallback")}</AlertDescription>
          </Alert>
        </Show>
      </div>
    </Show>
  );
};

/**
 * Non-blocking viewport-loader feedback. The map stays usable while it fetches
 * neighbouring tiles, and a failed tile request only surfaces a small notice.
 */
export const TrailMapTrailStatus = (props: { status: TrailLoadStatus; routeCount: number }) => {
  const { t } = useI18n();

  return (
    <Show when={props.status === "error" || (props.status === "loading" && props.routeCount === 0)}>
      <div class="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center px-3">
        <Badge
          variant={props.status === "error" ? "destructive" : "outline"}
          class="bg-background/85 shadow-sm backdrop-blur"
          aria-live="polite"
        >
          <Show when={props.status === "loading"} fallback={<span>{t("map.trails.error")}</span>}>
            <Spinner class="size-3" />
            <span>{t("map.trails.loading")}</span>
          </Show>
        </Badge>
      </div>
    </Show>
  );
};

/** One legend key: a swatch plus its label, with the text hidden on narrow screens. */
const LegendBadge = (props: { label: string; swatch: string }) => (
  <Badge
    as="li"
    variant="outline"
    class="gap-1 bg-background/60 px-1.5 font-normal"
    title={props.label}
    aria-label={props.label}
  >
    <span class={props.swatch} />
    <span class="hidden sm:inline">{props.label}</span>
  </Badge>
);

/** Route-marking and map-marker key, shown once the map has loaded. */
export const TrailMapLegend = (props: { routeCount: number }) => {
  const { t } = useI18n();
  const unmarked = () => t("map.legend.unmarked");

  return (
    <Card
      size="sm"
      class="pointer-events-auto absolute bottom-3 left-3 gap-1 bg-card/85 py-1.5 shadow-sm ring-border/60 backdrop-blur sm:py-2"
    >
      <Collapsible defaultOpen class="gap-1">
        <CollapsibleTrigger
          render={(triggerProps) => (
            <Button
              {...triggerProps}
              variant="ghost"
              size="xs"
              class="group/trigger mx-1.5 justify-between text-[0.65rem] font-medium tracking-wider text-muted-foreground uppercase"
            />
          )}
        >
          <span>{t("map.legend.title")}</span>
          <ChevronDown
            aria-hidden="true"
            class="transition-transform group-aria-expanded/trigger:rotate-180"
          />
        </CollapsibleTrigger>
        <CollapsibleContent class="flex flex-col gap-1 px-2 sm:px-3">
          <ul class="flex flex-wrap items-center gap-1 sm:gap-1.5">
            <For each={ROUTE_COLOURS}>
              {(colour) => {
                const label = () => legendLabel(t, colour);

                return (
                  <LegendBadge
                    label={label()}
                    swatch={cn("h-0 w-4 border-t-2 border-dashed", LEGEND_SWATCHES[colour])}
                  />
                );
              }}
            </For>
            <LegendBadge
              label={unmarked()}
              swatch="h-0 w-4 border-t-2 border-dashed border-[#c084fc]"
            />
          </ul>
          <Separator />
          <p class="hidden text-[0.65rem] font-medium tracking-wider text-muted-foreground uppercase sm:block">
            {t("map.legend.markers")}
          </p>
          <ul class="flex flex-wrap items-center gap-1 sm:gap-1.5">
            <For each={MARKER_LEGEND}>
              {(marker) => (
                <LegendBadge
                  label={t(marker.label)}
                  swatch={cn("size-2.5 rounded-full", marker.swatch)}
                />
              )}
            </For>
          </ul>
          <Separator />
          <p class="text-[0.65rem] text-muted-foreground">
            {t("map.routes", { count: props.routeCount })}
          </p>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  );
};

/** Attribution caption for the data and tiles behind the map. */
export const TrailMapFooter = () => (
  <footer class="flex shrink-0 flex-wrap items-center gap-x-1 px-1 text-xs leading-relaxed text-muted-foreground">
    <span>Data ©</span>
    <a
      class="py-1 underline underline-offset-2 hover:text-foreground"
      href="https://www.openstreetmap.org/copyright"
      target="_blank"
      rel="noreferrer"
    >
      OpenStreetMap contributors
    </a>
    <span>· Basemap</span>
    <a
      class="py-1 underline underline-offset-2 hover:text-foreground"
      href="https://openfreemap.org"
      target="_blank"
      rel="noreferrer"
    >
      OpenFreeMap
    </a>
    <span>
      (©{" "}
      <a
        class="py-1 underline underline-offset-2 hover:text-foreground"
        href="https://www.openmaptiles.org"
        target="_blank"
        rel="noreferrer"
      >
        OpenMapTiles
      </a>
      )
    </span>
    <span>· Terrain ©</span>
    <a
      class="py-1 underline underline-offset-2 hover:text-foreground"
      href="https://mapterhorn.com/attribution"
      target="_blank"
      rel="noreferrer"
    >
      Mapterhorn
    </a>
  </footer>
);
