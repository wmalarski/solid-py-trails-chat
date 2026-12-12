import { Badge } from "@app/ui/badge";
import { Button } from "@app/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@app/ui/card";
import { cn } from "@app/ui/cn";
import { createSignal, For, Show } from "solid-js";

import { useI18n } from "~/integrations/i18n";

import { useRoutePlanner } from "./route-planner-context";

/**
 * The route list. It mirrors the order used by the map line and gives every
 * reorder, removal, reverse, and reset action a labelled control. Native drag
 * handles the pointer path; the move buttons keep the same actions keyboard
 * reachable.
 */
export const RoutePlannerPanel = () => {
  const { t } = useI18n();
  const route = useRoutePlanner();
  const [draggingId, setDraggingId] = createSignal<string | null>(null);
  const [dropTargetId, setDropTargetId] = createSignal<string | null>(null);

  const move = (from: number, to: number) => {
    route.movePoint(from, to);
    setDraggingId(null);
    setDropTargetId(null);
  };

  return (
    <Card class="w-full">
      <CardHeader>
        <CardTitle>{t("route.title")}</CardTitle>
        <CardDescription>{t("route.description")}</CardDescription>
      </CardHeader>

      <CardContent class="flex flex-col gap-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <Badge variant="secondary">{t("route.count", { count: route.points().length })}</Badge>
          <div class="flex items-center gap-1.5">
            <Button
              type="button"
              size="xs"
              variant="outline"
              disabled={route.points().length < 2}
              onClick={() => route.reverse()}
            >
              {t("route.reverse")}
            </Button>
            <Button
              type="button"
              size="xs"
              variant="destructive"
              disabled={route.points().length === 0}
              onClick={() => route.reset()}
            >
              {t("route.clear")}
            </Button>
          </div>
        </div>

        <Show
          when={route.points().length > 0}
          fallback={<p class="text-sm text-muted-foreground">{t("route.empty")}</p>}
        >
          <ol class="flex max-h-72 flex-col gap-2 overflow-y-auto pe-1">
            <For each={route.points()}>
              {(point, index) => {
                const isDragging = () => draggingId() === point.id;
                const isDropTarget = () => dropTargetId() === point.id && !isDragging();

                return (
                  // Drag ordering is a pointer gesture; the move buttons keep
                  // the same actions keyboard accessible.
                  // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
                  <li
                    draggable="true"
                    data-route-point={point.key}
                    class={cn(
                      "flex items-center gap-2 rounded-lg border bg-muted/40 p-2 transition",
                      isDragging() && "opacity-50",
                      isDropTarget() && "ring-2 ring-primary/60",
                    )}
                    onDragStart={(event) => {
                      event.dataTransfer?.setData("text/plain", point.id);
                      if (event.dataTransfer) {
                        event.dataTransfer.effectAllowed = "move";
                      }
                      setDraggingId(point.id);
                    }}
                    onDragOver={(event) => {
                      event.preventDefault();
                      if (event.dataTransfer) {
                        event.dataTransfer.dropEffect = "move";
                      }
                      if (!isDragging()) {
                        setDropTargetId(point.id);
                      }
                    }}
                    onDrop={(event) => {
                      event.preventDefault();
                      const from = route
                        .points()
                        .findIndex((candidate) => candidate.id === draggingId());
                      const to = route.points().findIndex((candidate) => candidate.id === point.id);

                      if (from !== -1 && to !== -1) {
                        move(from, to);
                      } else {
                        setDraggingId(null);
                        setDropTargetId(null);
                      }
                    }}
                    onDragEnd={() => {
                      setDraggingId(null);
                      setDropTargetId(null);
                    }}
                  >
                    <span
                      aria-hidden="true"
                      class="cursor-grab text-base leading-none text-muted-foreground select-none active:cursor-grabbing"
                    >
                      ⋮⋮
                    </span>

                    <Badge variant="outline" class="min-w-6 justify-center">
                      {index() + 1}
                    </Badge>

                    <div class="flex min-w-0 flex-1 flex-col">
                      <span class="truncate text-sm font-medium">{point.name}</span>
                      <Show when={point.detail}>
                        {(detail) => (
                          <span class="truncate text-xs text-muted-foreground">{detail()}</span>
                        )}
                      </Show>
                    </div>

                    <div class="flex shrink-0 items-center gap-1">
                      <Button
                        type="button"
                        size="icon-xs"
                        variant="ghost"
                        disabled={index() === 0}
                        aria-label={t("route.moveUp", { name: point.name })}
                        onClick={() => move(index(), index() - 1)}
                      >
                        <span aria-hidden="true">↑</span>
                      </Button>
                      <Button
                        type="button"
                        size="icon-xs"
                        variant="ghost"
                        disabled={index() === route.points().length - 1}
                        aria-label={t("route.moveDown", { name: point.name })}
                        onClick={() => move(index(), index() + 1)}
                      >
                        <span aria-hidden="true">↓</span>
                      </Button>
                      <Button
                        type="button"
                        size="icon-xs"
                        variant="ghost"
                        aria-label={t("route.remove", { name: point.name })}
                        onClick={() => route.removePoint(point.id)}
                      >
                        <span aria-hidden="true">×</span>
                      </Button>
                    </div>
                  </li>
                );
              }}
            </For>
          </ol>
        </Show>
      </CardContent>
    </Card>
  );
};
