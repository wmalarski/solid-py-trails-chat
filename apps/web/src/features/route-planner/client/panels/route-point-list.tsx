import { Badge } from "@app/ui/badge";
import { ScrollArea } from "@app/ui/scroll-area";
import { For, Show } from "solid-js";

import { formatRouteCoordinate } from "~/features/route-planner/client/workspace/route-planner-model";
import type { RoutePlanPoint } from "~/features/route-planner/worker/contract";
import { useI18n } from "~/integrations/i18n";

const KIND_LABELS = {
  place: "route.points.kind.place",
  endpoint: "route.points.kind.endpoint",
  custom: "route.points.kind.custom",
} as const satisfies Record<RoutePlanPoint["kind"], string>;

/**
 * The route's stops in visiting order, each with the description the map
 * collected for it. The library and the chat context show this in place of a
 * bare point count, so both screens share one compact representation.
 */
export const RoutePointList = (props: { points: readonly RoutePlanPoint[] }) => {
  const { t } = useI18n();

  const describe = (point: RoutePlanPoint) =>
    point.detail || `${t(KIND_LABELS[point.kind])} · ${formatRouteCoordinate(point.coordinates)}`;

  return (
    <Show
      when={props.points.length > 0}
      fallback={<p class="text-xs text-muted-foreground">{t("route.points.none")}</p>}
    >
      <ScrollArea type="auto" class="[&>[data-slot=scroll-area-viewport]]:max-h-40">
        <ol class="flex flex-col gap-1 pe-3">
          <For each={props.points}>
            {(point, index) => (
              <li class="flex items-start gap-2">
                <Badge variant="outline" class="min-w-6 justify-center" aria-hidden="true">
                  {index() + 1}
                </Badge>
                <div class="flex min-w-0 flex-col">
                  <span class="truncate text-sm">{point.name}</span>
                  <span class="text-xs text-muted-foreground">{describe(point)}</span>
                </div>
              </li>
            )}
          </For>
        </ol>
      </ScrollArea>
    </Show>
  );
};
