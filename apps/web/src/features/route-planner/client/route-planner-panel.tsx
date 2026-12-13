import { Alert, AlertDescription, AlertTitle } from "@app/ui/alert";
import { Badge } from "@app/ui/badge";
import { Button } from "@app/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@app/ui/card";
import { cn } from "@app/ui/cn";
import { Input } from "@app/ui/input";
import { Label } from "@app/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@app/ui/select";
import { createSignal, Errored, For, Loading, Show } from "solid-js";

import type { RouteFolder } from "~/features/route-planner/worker/contract";
import { useI18n } from "~/integrations/i18n";

import { useRouteWorkspace } from "./route-workspace-context";

const NO_FOLDER = "none";
const FOLDER_LABEL = "route.folder";

const DraftFolderSelect = (props: { folders: RouteFolder[] }) => {
  const { t } = useI18n();
  const workspace = useRouteWorkspace();

  return (
    <Select
      value={workspace.draft.folderId ?? NO_FOLDER}
      onValueChange={(value) =>
        workspace.setDraftFolder(value === null || value === NO_FOLDER ? null : value)
      }
    >
      <SelectTrigger aria-label={t(FOLDER_LABEL)} class="w-full">
        <SelectValue />
      </SelectTrigger>
      <SelectContent class="w-(--anchor-width)">
        <SelectItem value={NO_FOLDER}>{t("route.noFolder")}</SelectItem>
        <For each={props.folders} keyed={(folder) => folder.id}>
          {(folder) => <SelectItem value={folder().id}>{folder().name}</SelectItem>}
        </For>
      </SelectContent>
    </Select>
  );
};

const DisabledFolderSelect = () => {
  const { t } = useI18n();

  return (
    <Select disabled value={NO_FOLDER}>
      <SelectTrigger aria-label={t(FOLDER_LABEL)} class="w-full">
        <SelectValue />
      </SelectTrigger>
    </Select>
  );
};

/**
 * The route list. It mirrors the order used by the map line and gives every
 * reorder, removal, reverse, and clear action a labelled control. Native drag
 * handles the pointer path; the move buttons keep the same actions keyboard
 * reachable.
 */
export const RoutePlannerPanel = () => {
  const { t } = useI18n();
  const workspace = useRouteWorkspace();
  const [draggingId, setDraggingId] = createSignal<string | null>(null);
  const [dropTargetId, setDropTargetId] = createSignal<string | null>(null);

  const move = (from: number, to: number) => {
    workspace.movePoint(from, to);
    setDraggingId(null);
    setDropTargetId(null);
  };

  const canSave = () =>
    workspace.draft.name.trim().length > 0 &&
    !workspace.saving() &&
    (workspace.draft.id === null || workspace.draft.dirty);

  return (
    <Card class="w-full">
      <CardHeader>
        <CardTitle>{t("route.title")}</CardTitle>
        <CardDescription>{t("route.description")}</CardDescription>
      </CardHeader>

      <CardContent class="flex flex-col gap-4">
        <div class="flex flex-col gap-2">
          <Label for="route-draft-name">{t("route.name")}</Label>
          <Input
            id="route-draft-name"
            value={workspace.draft.name}
            placeholder={t("route.namePlaceholder")}
            onValueChange={(name) => workspace.setDraftName(name)}
          />
        </div>

        <div class="flex flex-col gap-2">
          <span class="text-sm font-medium">{t(FOLDER_LABEL)}</span>
          <Errored fallback={<DisabledFolderSelect />}>
            <Loading fallback={<DisabledFolderSelect />}>
              <DraftFolderSelect folders={workspace.folders()} />
            </Loading>
          </Errored>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="xs"
            variant={workspace.draft.done ? "secondary" : "outline"}
            aria-pressed={workspace.draft.done ? "true" : "false"}
            onClick={() => workspace.setDraftDone(!workspace.draft.done)}
          >
            {workspace.draft.done ? t("route.done") : t("route.notDone")}
          </Button>
          <Button
            type="button"
            size="xs"
            variant={workspace.draft.visible ? "secondary" : "outline"}
            aria-pressed={workspace.draft.visible ? "true" : "false"}
            onClick={() => workspace.setDraftVisible(!workspace.draft.visible)}
          >
            {workspace.draft.visible ? t("route.visible") : t("route.hidden")}
          </Button>
          <Show when={workspace.draft.dirty}>
            <Badge variant="destructive">{t("route.unsaved")}</Badge>
          </Show>
          <Show when={!workspace.draft.dirty && workspace.draft.id !== null}>
            <Badge variant="outline">{t("route.saved")}</Badge>
          </Show>
        </div>

        <div class="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            disabled={!canSave()}
            onClick={() => void workspace.saveDraft()}
          >
            {workspace.saving() ? t("route.saving") : t("route.save")}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={
              workspace.saving() ||
              workspace.draft.id === null ||
              workspace.draft.name.trim().length === 0
            }
            onClick={() => void workspace.saveAsNew()}
          >
            {t("route.saveAsNew")}
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => workspace.newDraft()}>
            {t("route.newRoute")}
          </Button>
        </div>

        <Show when={workspace.error()}>
          {(failure) => (
            <Alert variant="destructive">
              <AlertTitle>{t("library.error.title")}</AlertTitle>
              <AlertDescription>
                <p>{failure().message}</p>
                <p class="text-xs">{t("library.error.code", { code: failure().code })}</p>
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  class="mt-2"
                  onClick={() => workspace.clearError()}
                >
                  {t("library.cancel")}
                </Button>
              </AlertDescription>
            </Alert>
          )}
        </Show>

        <div class="flex flex-wrap items-center justify-between gap-2">
          <Badge variant="secondary">
            {t("route.count", { count: workspace.draft.points.length })}
          </Badge>
          <div class="flex items-center gap-1.5">
            <Button
              type="button"
              size="xs"
              variant="outline"
              disabled={workspace.draft.points.length < 2}
              onClick={() => workspace.reverse()}
            >
              {t("route.reverse")}
            </Button>
            <Button
              type="button"
              size="xs"
              variant="destructive"
              disabled={workspace.draft.points.length === 0}
              onClick={() => workspace.clearPoints()}
            >
              {t("route.clear")}
            </Button>
          </div>
        </div>

        <Show
          when={workspace.draft.points.length > 0}
          fallback={<p class="text-sm text-muted-foreground">{t("route.empty")}</p>}
        >
          <ol class="flex max-h-72 flex-col gap-2 overflow-y-auto pe-1">
            <For each={workspace.draft.points}>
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
                      const from = workspace.draft.points.findIndex(
                        (candidate) => candidate.id === draggingId(),
                      );
                      const to = workspace.draft.points.findIndex(
                        (candidate) => candidate.id === point.id,
                      );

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
                        disabled={index() === workspace.draft.points.length - 1}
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
                        onClick={() => workspace.removePoint(point.id)}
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
