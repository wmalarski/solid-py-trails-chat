import { Alert, AlertDescription, AlertTitle } from "@app/ui/alert";
import { Badge } from "@app/ui/badge";
import { Button } from "@app/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@app/ui/card";
import { ScrollArea } from "@app/ui/scroll-area";
import { Sortable, SortableHandle, SortableItem } from "@app/ui/sortable";
import { createSignal, Errored, Loading, Show } from "solid-js";

import { ShowOnMapButton } from "~/features/map/client/view/show-on-map-button";
import type { RoutePoint } from "~/features/route-planner/client/workspace/route-planner-model";
import { useRouteWorkspace } from "~/features/route-planner/client/workspace/route-workspace-context";
import { useI18n } from "~/integrations/i18n";

import type { SaveDialogMode } from "./route-save-dialog";
import { RouteSaveDialog } from "./route-save-dialog";
import { RouteSummary } from "./route-summary";

/** The saved route's folder name, shown beside the title once the library loads. */
const FolderTag = (props: { folderId: string }) => {
  const workspace = useRouteWorkspace();
  const folderName = () => workspace.folders().find((folder) => folder.id === props.folderId)?.name;

  return (
    <Errored fallback={null}>
      <Loading fallback={null}>
        <Show when={folderName()}>{(name) => <Badge variant="secondary">{name()}</Badge>}</Show>
      </Loading>
    </Errored>
  );
};

/** Draft title plus the saved/folder state that describes it. */
const RoutePlannerHeader = (props: { title: string }) => {
  const { t } = useI18n();
  const workspace = useRouteWorkspace();

  return (
    <CardHeader>
      <CardTitle class="flex min-w-0 flex-wrap items-center gap-2">
        <span class="min-w-0 truncate">{props.title}</span>
        <Show when={workspace.draft.id === null ? null : workspace.draft.folderId}>
          {(folderId) => <FolderTag folderId={folderId()} />}
        </Show>
      </CardTitle>
      <CardDescription>{t("route.description")}</CardDescription>
      <CardAction class="flex flex-wrap items-center justify-end gap-2">
        <Show when={workspace.draft.dirty}>
          <Badge variant="destructive">{t("route.unsaved")}</Badge>
        </Show>
        <Show when={!workspace.draft.dirty && workspace.draft.id !== null}>
          <Badge variant="outline">{t("route.saved")}</Badge>
        </Show>
      </CardAction>
    </CardHeader>
  );
};

/** The workspace failure that stopped the last save or library action. */
const RoutePlannerError = () => {
  const { t } = useI18n();
  const workspace = useRouteWorkspace();

  return (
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
  );
};

/** Draft point count and the bulk actions that apply to the whole list. */
const RoutePlannerToolbar = (props: { title: string }) => {
  const { t } = useI18n();
  const workspace = useRouteWorkspace();

  return (
    <div class="flex flex-wrap items-center justify-between gap-2">
      <Badge variant="secondary">
        {t("route.count", { count: workspace.draft.points.length })}
      </Badge>
      <div class="flex items-center gap-1.5">
        <ShowOnMapButton variant="outline" name={props.title} points={workspace.draft.points} />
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
  );
};

/** One sortable draft stop with its position, detail, and row actions. */
const RoutePointRow = (props: { point: RoutePoint }) => {
  const { t } = useI18n();
  const workspace = useRouteWorkspace();

  const index = () =>
    workspace.draft.points.findIndex((candidate) => candidate.id === props.point.id);

  return (
    <SortableItem
      value={props.point.id}
      data-route-point={props.point.key}
      class="flex items-center gap-2 rounded-lg border bg-muted/40 p-2 transition data-moving:ring-2 data-moving:ring-primary/60"
    >
      <SortableHandle
        aria-label={t("route.reorder", { name: props.point.name })}
        class="text-muted-foreground"
      />

      <Badge variant="outline" class="min-w-6 justify-center">
        {index() + 1}
      </Badge>

      <div class="flex min-w-0 flex-1 flex-col">
        <span class="truncate text-sm font-medium">{props.point.name}</span>
        <Show when={props.point.detail}>
          {(detail) => <span class="truncate text-xs text-muted-foreground">{detail()}</span>}
        </Show>
      </div>

      <div class="flex shrink-0 items-center gap-1">
        <Button
          type="button"
          size="icon-xs"
          variant="ghost"
          disabled={index() === 0}
          aria-label={t("route.moveUp", { name: props.point.name })}
          onClick={() => workspace.movePoint(index(), index() - 1)}
        >
          <span aria-hidden="true">↑</span>
        </Button>
        <Button
          type="button"
          size="icon-xs"
          variant="ghost"
          disabled={index() === workspace.draft.points.length - 1}
          aria-label={t("route.moveDown", { name: props.point.name })}
          onClick={() => workspace.movePoint(index(), index() + 1)}
        >
          <span aria-hidden="true">↓</span>
        </Button>
        <Button
          type="button"
          size="icon-xs"
          variant="ghost"
          aria-label={t("route.remove", { name: props.point.name })}
          onClick={() => workspace.removePoint(props.point.id)}
        >
          <span aria-hidden="true">×</span>
        </Button>
      </div>
    </SortableItem>
  );
};

/** The sortable draft list, including the pointer/keyboard reorder translation. */
const RouteDraftList = () => {
  const { t } = useI18n();
  const workspace = useRouteWorkspace();

  /**
   * The sortable list reports the whole order after a drop. The workspace moves
   * one point at a time, so find the point that changed place and hand its old
   * and new index to `movePoint`.
   */
  const reorderPoints = (nextPoints: readonly RoutePoint[]) => {
    const currentPoints = workspace.draft.points;

    if (nextPoints.length !== currentPoints.length) {
      return;
    }

    const from = currentPoints.findIndex((point, index) => point.id !== nextPoints[index]?.id);
    const moved = from === -1 ? undefined : currentPoints[from];
    const to = moved ? nextPoints.findIndex((point) => point.id === moved.id) : -1;

    if (moved && to !== -1) {
      workspace.movePoint(from, to);
    }
  };

  return (
    <Show
      when={workspace.draft.points.length > 0}
      fallback={<p class="text-sm text-muted-foreground">{t("route.empty")}</p>}
    >
      <ScrollArea type="auto" class="min-h-0 flex-1">
        <Sortable
          aria-label={t("route.pointsLabel")}
          value={workspace.draft.points}
          getKey={(point) => point.id}
          getLabel={(point) => point.name}
          onValueChange={reorderPoints}
          class="pe-3"
        >
          {(point) => <RoutePointRow point={point} />}
        </Sortable>
      </ScrollArea>
    </Show>
  );
};

/** Footer actions and the save dialog they open, kept together so the panel only lays them out. */
const RouteSaveActions = () => {
  const { t } = useI18n();
  const workspace = useRouteWorkspace();
  const [saveDialog, setSaveDialog] = createSignal<SaveDialogMode | null>(null);
  const [saveName, setSaveName] = createSignal("");
  const [saveFolderId, setSaveFolderId] = createSignal<string | null>(null);

  const canSave = () =>
    !workspace.saving() &&
    workspace.draft.points.length > 0 &&
    (workspace.draft.id === null || workspace.draft.dirty);

  const canReset = () =>
    !workspace.saving() &&
    (workspace.draft.id !== null || workspace.draft.dirty || workspace.draft.points.length > 0);

  const openSaveDialog = (mode: SaveDialogMode) => {
    workspace.clearError();
    setSaveName(workspace.draft.name);
    setSaveFolderId(workspace.draft.folderId);
    setSaveDialog(mode);
  };

  const requestSave = () => {
    if (workspace.draft.id === null) {
      openSaveDialog("save");
      return;
    }

    void workspace.saveDraft();
  };

  const resetPlanner = () => {
    workspace.clearError();
    workspace.newDraft();
  };

  return (
    <>
      <CardFooter class="justify-end gap-1.5">
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={!canReset()}
          onClick={resetPlanner}
        >
          {t("route.reset")}
        </Button>
        <Button type="button" size="sm" disabled={!canSave()} onClick={requestSave}>
          {workspace.saving() ? t("route.saving") : t("route.save")}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={
            workspace.saving() || workspace.draft.id === null || workspace.draft.points.length === 0
          }
          onClick={() => openSaveDialog("saveAsNew")}
        >
          {t("route.saveAsNew")}
        </Button>
      </CardFooter>

      <RouteSaveDialog
        mode={saveDialog()}
        name={saveName()}
        folderId={saveFolderId()}
        onNameChange={setSaveName}
        onFolderChange={setSaveFolderId}
        onOpenChange={(open) => {
          if (!open) {
            setSaveDialog(null);
          }
        }}
      />
    </>
  );
};

/**
 * The route list. It mirrors the order used by the map line and gives every
 * reorder, removal, reverse, and clear action a labelled control. The shared
 * sortable list handles pointer and keyboard reordering; the move buttons keep
 * a direct one-step action beside each row.
 */
export const RoutePlannerPanel = () => {
  const { t } = useI18n();
  const workspace = useRouteWorkspace();

  const title = () => {
    const name = workspace.draft.name.trim();

    return workspace.draft.id !== null && name.length > 0 ? name : t("route.title");
  };

  return (
    <Card class="min-h-0 w-full flex-1">
      <RoutePlannerHeader title={title()} />

      <CardContent class="flex min-h-0 flex-1 flex-col gap-4">
        <RoutePlannerError />
        <RoutePlannerToolbar title={title()} />
        <RouteSummary />
        <RouteDraftList />
      </CardContent>

      <RouteSaveActions />
    </Card>
  );
};
