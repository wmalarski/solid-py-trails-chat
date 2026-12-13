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
import { cn } from "@app/ui/cn";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@app/ui/dialog";
import { Input } from "@app/ui/input";
import { Label } from "@app/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@app/ui/select";
import { createSignal, Errored, For, Loading, Show } from "solid-js";

import type { RouteFolder } from "~/features/route-planner/worker/contract";
import { useI18n } from "~/integrations/i18n";

import { useRouteWorkspace } from "./route-workspace-context";

const NO_FOLDER = "none";
const FOLDER_LABEL = "route.folder";

type SaveDialogMode = "save" | "saveAsNew";

const FolderSelect = (props: {
  folders: RouteFolder[];
  value: string | null;
  onChange: (folderId: string | null) => void;
}) => {
  const { t } = useI18n();

  return (
    <Select
      value={props.value ?? NO_FOLDER}
      onValueChange={(value) =>
        props.onChange(value === null || value === NO_FOLDER ? null : value)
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
  const [saveDialog, setSaveDialog] = createSignal<SaveDialogMode | null>(null);
  const [saveName, setSaveName] = createSignal("");
  const [saveFolderId, setSaveFolderId] = createSignal<string | null>(null);

  const move = (from: number, to: number) => {
    workspace.movePoint(from, to);
    setDraggingId(null);
    setDropTargetId(null);
  };

  const canSave = () =>
    !workspace.saving() &&
    workspace.draft.points.length > 0 &&
    (workspace.draft.id === null || workspace.draft.dirty);

  const canSubmitSave = () => saveName().trim().length > 0 && !workspace.saving();

  const title = () => {
    const name = workspace.draft.name.trim();

    return workspace.draft.id !== null && name.length > 0 ? name : t("route.title");
  };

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

  const submitSave = async () => {
    const mode = saveDialog();
    const name = saveName().trim();

    if (mode === null || name.length === 0) {
      return;
    }

    const details = { name, folderId: saveFolderId() };
    const saved =
      mode === "save" ? await workspace.saveDraft(details) : await workspace.saveAsNew(details);

    if (saved) {
      setSaveDialog(null);
    }
  };

  return (
    <>
      <Card class="w-full">
        <CardHeader>
          <CardTitle class="flex min-w-0 flex-wrap items-center gap-2">
            <span class="min-w-0 truncate">{title()}</span>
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

        <CardContent class="flex flex-col gap-4">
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

        <CardFooter class="justify-end gap-1.5">
          <Button type="button" size="sm" disabled={!canSave()} onClick={requestSave}>
            {workspace.saving() ? t("route.saving") : t("route.save")}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={
              workspace.saving() ||
              workspace.draft.id === null ||
              workspace.draft.points.length === 0
            }
            onClick={() => openSaveDialog("saveAsNew")}
          >
            {t("route.saveAsNew")}
          </Button>
        </CardFooter>
      </Card>

      <Dialog
        open={saveDialog() !== null}
        onOpenChange={(open) => {
          if (!open) {
            setSaveDialog(null);
          }
        }}
      >
        <DialogContent>
          <form
            class="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              void submitSave();
            }}
          >
            <DialogHeader>
              <DialogTitle>
                {saveDialog() === "saveAsNew"
                  ? t("route.saveDialog.titleAsNew")
                  : t("route.saveDialog.title")}
              </DialogTitle>
              <DialogDescription>
                {saveDialog() === "saveAsNew"
                  ? t("route.saveDialog.descriptionAsNew")
                  : t("route.saveDialog.description")}
              </DialogDescription>
            </DialogHeader>

            <div class="flex flex-col gap-2">
              <Label for="route-save-name">{t("route.name")}</Label>
              <Input
                id="route-save-name"
                value={saveName()}
                placeholder={t("route.namePlaceholder")}
                onValueChange={(name) => setSaveName(name)}
              />
            </div>

            <div class="flex flex-col gap-2">
              <span class="text-sm font-medium">{t(FOLDER_LABEL)}</span>
              <Errored fallback={<DisabledFolderSelect />}>
                <Loading fallback={<DisabledFolderSelect />}>
                  <FolderSelect
                    folders={workspace.folders()}
                    value={saveFolderId()}
                    onChange={(folderId) => setSaveFolderId(folderId)}
                  />
                </Loading>
              </Errored>
            </div>

            <Show when={workspace.error()}>
              {(failure) => (
                <Alert variant="destructive">
                  <AlertTitle>{t("library.error.title")}</AlertTitle>
                  <AlertDescription>{failure().message}</AlertDescription>
                </Alert>
              )}
            </Show>

            <DialogFooter>
              <DialogClose
                render={(partProps) => <Button {...partProps} type="button" variant="outline" />}
              >
                {t("library.cancel")}
              </DialogClose>
              <Button type="submit" disabled={!canSubmitSave()}>
                {workspace.saving() ? t("route.saving") : t("route.saveDialog.confirm")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
};
