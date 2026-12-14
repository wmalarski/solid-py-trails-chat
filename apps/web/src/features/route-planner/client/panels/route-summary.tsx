import { Button } from "@app/ui/button";
import { Spinner } from "@app/ui/spinner";
import { createMemo, Show } from "solid-js";

import {
  formatRouteDistance,
  formatRouteElevation,
  sampleRouteProfile,
} from "~/features/route-planner/client/workspace/route-planner-model";
import { useRouteWorkspace } from "~/features/route-planner/client/workspace/route-workspace-context";
import { elevationAtDistance, elevationProfile } from "~/features/route-planner/route-geometry";
import type { RouteGeometry } from "~/features/route-planner/worker/contract";
import { useI18n } from "~/integrations/i18n";

const CHART_WIDTH = 320;
const CHART_HEIGHT = 96;
const CHART_PADDING_X = 4;
const CHART_PADDING_Y = 10;
const MAX_CHART_SAMPLES = 160;

type ChartPoint = {
  x: number;
  y: number;
};

const buildChartPath = (points: readonly ChartPoint[]): string =>
  points
    .map((point, index) => `${index === 0 ? "M" : "L"}${point.x.toFixed(1)} ${point.y.toFixed(1)}`)
    .join(" ");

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
            class="h-24 w-full text-orange-500"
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
          <div class="flex justify-between text-xs text-muted-foreground">
            <span>0 km</span>
            <span>{formatRouteDistance(props.geometry.distanceMeters)}</span>
          </div>
          <div class="min-h-4">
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
