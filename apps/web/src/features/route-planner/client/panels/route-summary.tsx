import { Button } from "@app/ui/button";
import { Spinner } from "@app/ui/spinner";
import { createMemo, For, Show } from "solid-js";

import {
  formatRouteDistance,
  formatRouteElevation,
  sampleRouteProfile,
} from "~/features/route-planner/client/workspace/route-planner-model";
import { useRouteWorkspace } from "~/features/route-planner/client/workspace/route-workspace-context";
import { elevationAtDistance, elevationProfile } from "~/features/route-planner/route-geometry";
import { summarizeRouteSurfaces, surfaceAtDistance } from "~/features/route-planner/route-surface";
import type { RouteGeometry, RouteTerrainType } from "~/features/route-planner/worker/contract";
import { useI18n } from "~/integrations/i18n";

const CHART_WIDTH = 320;
const CHART_HEIGHT = 96;
const CHART_PADDING_X = 4;
const CHART_PADDING_Y = 10;
const MAX_CHART_SAMPLES = 160;
// The SVG keeps its 320×96 aspect ratio at a fixed 96px height, so its painted
// width is 320px. Constraining the chart and surface line to that width keeps
// them the same size instead of letterboxing the chart inside a wider card.
const CHART_FRAME_CLASS = "mx-auto w-full max-w-[20rem]";

const SURFACE_COLOURS: Record<RouteTerrainType, string> = {
  asphalt: "#64748b",
  paved: "#d97706",
  natural: "#16a34a",
  unknown: "#94a3b8",
};

const SURFACE_LABEL_KEYS = {
  asphalt: "route.surface.types.asphalt",
  paved: "route.surface.types.paved",
  natural: "route.surface.types.natural",
  unknown: "route.surface.types.unknown",
} as const;

const surfaceLabel = (t: ReturnType<typeof useI18n>["t"], type: RouteTerrainType): string =>
  t(SURFACE_LABEL_KEYS[type]);

const formatSurfaceShare = (share: number): string => {
  const percent = share * 100;

  return percent > 0 && percent < 1 ? "<1%" : `${Math.round(percent)}%`;
};

const surfaceDistanceAtClientX = (
  clientX: number,
  element: HTMLElement,
  totalDistanceMeters: number,
): number | null => {
  if (totalDistanceMeters <= 0) {
    return null;
  }

  const bounds = element.getBoundingClientRect();

  if (bounds.width <= 0) {
    return null;
  }

  const ratio = Math.min(1, Math.max(0, (clientX - bounds.left) / bounds.width));
  return ratio * totalDistanceMeters;
};

type ChartPoint = {
  x: number;
  y: number;
};

const buildChartPath = (points: readonly ChartPoint[]): string =>
  points
    .map((point, index) => `${index === 0 ? "M" : "L"}${point.x.toFixed(1)} ${point.y.toFixed(1)}`)
    .join(" ");

/** A tiny colour dot matching the route surface line and its legend. */
const SurfaceSwatch = (props: { type: RouteTerrainType }) => (
  <span
    aria-hidden="true"
    class="inline-block size-2 shrink-0 rounded-full"
    style={{ "background-color": SURFACE_COLOURS[props.type] }}
  />
);

/**
 * The coloured line under the elevation chart: one segment per terrain type,
 * aligned with the chart's distance axis. Hovering it shares the chart's hover
 * distance, so the guide line, map marker, and terrain tooltip all agree.
 */
const RouteSurfaceLine = (props: { geometry: RouteGeometry }) => {
  const { t } = useI18n();
  const workspace = useRouteWorkspace();

  const surfaces = () => props.geometry.surfaces;
  const summary = createMemo(() => summarizeRouteSurfaces(surfaces()));

  const hoveredType = createMemo(() => {
    const distance = workspace.profileHover();

    if (distance === null) {
      return null;
    }

    return surfaceAtDistance(surfaces(), distance)?.type ?? null;
  });

  const tooltipLeft = createMemo(() => {
    const distance = workspace.profileHover();
    const totalDistance = props.geometry.distanceMeters;

    if (distance === null || totalDistance <= 0) {
      return 50;
    }

    const percent = Math.min(100, Math.max(0, (distance / totalDistance) * 100));
    return Math.min(92, Math.max(8, percent));
  });

  const handlePointerMove = (event: PointerEvent & { currentTarget: HTMLDivElement }): void => {
    const distance = surfaceDistanceAtClientX(
      event.clientX,
      event.currentTarget,
      props.geometry.distanceMeters,
    );

    if (distance !== null) {
      workspace.setProfileHover(distance);
    }
  };

  const clearHover = (): void => {
    workspace.setProfileHover(null);
  };

  return (
    <Show when={surfaces().length > 0}>
      <div class={`${CHART_FRAME_CLASS} flex flex-col gap-1.5`}>
        <div class="relative">
          <div
            role="img"
            aria-label={t("route.surface.label", {
              breakdown: summary()
                .map((entry) => `${surfaceLabel(t, entry.type)} ${formatSurfaceShare(entry.share)}`)
                .join(", "),
            })}
            class="relative h-2 w-full cursor-crosshair overflow-hidden rounded-full bg-muted"
            onPointerMove={handlePointerMove}
            onPointerLeave={clearHover}
            onPointerCancel={clearHover}
          >
            <For each={surfaces()}>
              {(section) => (
                <span
                  class="absolute inset-y-0"
                  data-surface-type={section.type}
                  style={{
                    left: `${(section.startMeters / props.geometry.distanceMeters) * 100}%`,
                    width: `${
                      ((section.endMeters - section.startMeters) / props.geometry.distanceMeters) *
                      100
                    }%`,
                    "background-color": SURFACE_COLOURS[section.type],
                  }}
                />
              )}
            </For>
          </div>
          <Show when={hoveredType()}>
            {(type) => (
              <div
                role="tooltip"
                class="pointer-events-none absolute -top-8 z-10 flex -translate-x-1/2 items-center gap-1.5 rounded-md border bg-popover px-2 py-1 text-xs whitespace-nowrap text-popover-foreground shadow-md"
                style={{ left: `${tooltipLeft()}%` }}
              >
                <SurfaceSwatch type={type()} />
                {surfaceLabel(t, type())}
              </div>
            )}
          </Show>
        </div>
        <div
          role="group"
          aria-label={t("route.surface.title")}
          class="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground"
        >
          <For each={summary()}>
            {(entry) => (
              <span class="flex items-center gap-1" data-surface-summary={entry.type}>
                <SurfaceSwatch type={entry.type} />
                <span>{surfaceLabel(t, entry.type)}</span>
                <span class="font-medium text-foreground">{formatSurfaceShare(entry.share)}</span>
              </span>
            )}
          </For>
        </div>
      </div>
    </Show>
  );
};

/** Converts a pointer's screen x to a route distance inside the chart plot. */
const chartDistanceAtClientX = (
  clientX: number,
  svg: SVGSVGElement,
  totalDistanceMeters: number,
): number | null => {
  if (totalDistanceMeters <= 0) {
    return null;
  }

  const matrix = svg.getScreenCTM();

  if (!matrix) {
    return null;
  }

  const point = new DOMPoint(clientX, 0).matrixTransform(matrix.inverse());
  const plotWidth = CHART_WIDTH - CHART_PADDING_X * 2;
  const x = Math.min(CHART_WIDTH - CHART_PADDING_X, Math.max(CHART_PADDING_X, point.x));

  return ((x - CHART_PADDING_X) / plotWidth) * totalDistanceMeters;
};

/** Draws the elevation profile as a filled line chart with a zero baseline. */
const ElevationChart = (props: { geometry: RouteGeometry }) => {
  const { t } = useI18n();
  const workspace = useRouteWorkspace();

  const profile = createMemo(() =>
    elevationProfile(props.geometry.coordinates, props.geometry.distanceMeters),
  );

  const sampled = createMemo(() => sampleRouteProfile(profile(), MAX_CHART_SAMPLES));

  const range = createMemo(() => {
    const elevations = profile().map((point) => point.elevationMeters);

    if (elevations.length === 0) {
      return null;
    }

    const minimum = Math.min(...elevations);
    const maximum = Math.max(...elevations);

    return { minimum, maximum, span: Math.max(maximum - minimum, 1) };
  });

  const chart = createMemo(() => {
    const points = sampled();
    const bounds = range();
    const lastDistance = props.geometry.distanceMeters;

    if (!bounds || points.length < 2 || lastDistance <= 0) {
      return null;
    }

    const drawableHeight = CHART_HEIGHT - CHART_PADDING_Y * 2;
    const drawableWidth = CHART_WIDTH - CHART_PADDING_X * 2;
    const coordinates = points.map((point) => ({
      x: CHART_PADDING_X + (point.distanceMeters / lastDistance) * drawableWidth,
      y:
        CHART_PADDING_Y +
        drawableHeight -
        ((point.elevationMeters - bounds.minimum) / bounds.span) * drawableHeight,
    }));
    const line = buildChartPath(coordinates);
    const first = coordinates[0];
    const last = coordinates.at(-1);

    if (!first || !last) {
      return null;
    }

    return {
      line,
      area: `${line} L${last.x.toFixed(1)} ${CHART_HEIGHT} L${first.x.toFixed(1)} ${CHART_HEIGHT} Z`,
      minimum: bounds.minimum,
      maximum: bounds.maximum,
    };
  });

  const hoverX = createMemo(() => {
    const distance = workspace.profileHover();
    const lastDistance = props.geometry.distanceMeters;

    if (distance === null || lastDistance <= 0 || !chart()) {
      return null;
    }

    const ratio = Math.min(1, Math.max(0, distance / lastDistance));
    return CHART_PADDING_X + ratio * (CHART_WIDTH - CHART_PADDING_X * 2);
  });

  const hoverPoint = createMemo(() => {
    const distance = workspace.profileHover();

    if (distance === null || !chart()) {
      return null;
    }

    const elevationMeters = elevationAtDistance(profile(), distance);

    return elevationMeters === null ? null : { distanceMeters: distance, elevationMeters };
  });

  const handlePointerMove = (event: PointerEvent & { currentTarget: SVGSVGElement }): void => {
    const distance = chartDistanceAtClientX(
      event.clientX,
      event.currentTarget,
      props.geometry.distanceMeters,
    );

    if (distance !== null) {
      workspace.setProfileHover(distance);
    }
  };

  const clearHover = (): void => {
    workspace.setProfileHover(null);
  };

  return (
    <Show when={chart()}>
      {(drawing) => (
        <figure class="flex flex-col gap-1">
          <div class="flex items-baseline justify-between">
            <span class="text-xs font-medium text-muted-foreground">
              {t("route.elevation.title")}
            </span>
            <span class="text-xs text-muted-foreground">
              {t("route.elevation.range", {
                low: Math.round(drawing().minimum),
                high: Math.round(drawing().maximum),
              })}
            </span>
          </div>
          <svg
            viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
            class={`${CHART_FRAME_CLASS} h-24 text-orange-500`}
            role="img"
            aria-label={t("route.elevation.label", {
              low: Math.round(drawing().minimum),
              high: Math.round(drawing().maximum),
              distance: formatRouteDistance(props.geometry.distanceMeters),
            })}
            onPointerMove={handlePointerMove}
            onPointerLeave={clearHover}
            onPointerCancel={clearHover}
          >
            <path d={drawing().area} fill="currentColor" fill-opacity="0.18" />
            <path
              d={drawing().line}
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
            <Show when={hoverX()}>
              {(x) => (
                <line
                  data-elevation-hover="true"
                  x1={x()}
                  x2={x()}
                  y1={0}
                  y2={CHART_HEIGHT}
                  stroke="currentColor"
                  stroke-opacity="0.55"
                  stroke-width="1.5"
                  pointer-events="none"
                />
              )}
            </Show>
          </svg>
          <div class={`${CHART_FRAME_CLASS} flex justify-between text-xs text-muted-foreground`}>
            <span>0 km</span>
            <span>{formatRouteDistance(props.geometry.distanceMeters)}</span>
          </div>
          <RouteSurfaceLine geometry={props.geometry} />
          <div class={`${CHART_FRAME_CLASS} min-h-4`}>
            <Show when={hoverPoint()}>
              {(point) => (
                <dl class="flex justify-between gap-2 text-xs">
                  <div class="flex items-baseline gap-1">
                    <dt class="text-muted-foreground">{t("route.elevation.hover.distance")}</dt>
                    <dd class="font-medium">{formatRouteDistance(point().distanceMeters)}</dd>
                  </div>
                  <div class="flex items-baseline gap-1">
                    <dt class="text-muted-foreground">{t("route.elevation.hover.altitude")}</dt>
                    <dd class="font-medium">{formatRouteElevation(point().elevationMeters)}</dd>
                  </div>
                </dl>
              )}
            </Show>
          </div>
        </figure>
      )}
    </Show>
  );
};

/** Distance, elevation gain, and the profile of the routed draft. */
const RouteMetrics = (props: { geometry: RouteGeometry }) => {
  const { t } = useI18n();

  return (
    <>
      <dl class="grid grid-cols-3 gap-2">
        <div class="rounded-lg border bg-muted/40 p-2">
          <dt class="text-xs text-muted-foreground">{t("route.metrics.distance")}</dt>
          <dd class="text-sm font-semibold">
            {formatRouteDistance(props.geometry.distanceMeters)}
          </dd>
        </div>
        <div class="rounded-lg border bg-muted/40 p-2">
          <dt class="text-xs text-muted-foreground">{t("route.metrics.ascent")}</dt>
          <dd class="text-sm font-semibold">{formatRouteElevation(props.geometry.ascentMeters)}</dd>
        </div>
        <div class="rounded-lg border bg-muted/40 p-2">
          <dt class="text-xs text-muted-foreground">{t("route.metrics.descent")}</dt>
          <dd class="text-sm font-semibold">
            {formatRouteElevation(props.geometry.descentMeters)}
          </dd>
        </div>
      </dl>

      <ElevationChart geometry={props.geometry} />
    </>
  );
};

/** The routed draft's summary; hidden until there is a leg to route. */
export const RouteSummary = () => {
  const { t } = useI18n();
  const workspace = useRouteWorkspace();

  return (
    <Show when={workspace.draft.points.length > 1}>
      <section
        class="flex shrink-0 flex-col gap-2"
        aria-label={t("route.metrics.title")}
        aria-busy={workspace.draft.routing ? "true" : "false"}
      >
        <Show when={workspace.draft.routing}>
          <p class="flex items-center gap-2 text-xs text-muted-foreground">
            <Spinner aria-label={t("route.metrics.routing")} />
            {t("route.metrics.routing")}
          </p>
        </Show>

        <Show when={workspace.draft.routingError !== null}>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <p class="text-xs text-destructive" role="status">
              {t("route.metrics.unavailable")}
            </p>
            <Button
              type="button"
              size="xs"
              variant="outline"
              onClick={() => void workspace.retryRoute()}
            >
              {t("route.metrics.retry")}
            </Button>
          </div>
        </Show>

        <Show when={workspace.draft.geometry}>
          {(geometry) => (
            <>
              <RouteMetrics geometry={geometry()} />
              <p class="text-[0.7rem] text-muted-foreground">{t("route.elevation.attribution")}</p>
            </>
          )}
        </Show>
      </section>
    </Show>
  );
};
