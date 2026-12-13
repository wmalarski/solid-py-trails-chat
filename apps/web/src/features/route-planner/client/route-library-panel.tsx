import { Alert, AlertDescription, AlertTitle } from "@app/ui/alert";
import { Badge } from "@app/ui/badge";
import { Button } from "@app/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@app/ui/card";
import { Input } from "@app/ui/input";
import { Label } from "@app/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@app/ui/select";
import { createMemo, createSignal, Errored, For, Loading, Show } from "solid-js";

import type { RouteFolder, RoutePlan } from "~/features/route-planner/worker/contract";
import { useI18n } from "~/integrations/i18n";

import { useRouteWorkspace } from "./route-workspace-context";

const NO_FOLDER = "none";
const CANCEL_LABEL = "library.cancel";

type FolderSectionData = {
  id: string | null;
  name: string;
  folder: RouteFolder | null;
  routes: RoutePlan[];
};

const routeCount = (routes: readonly RoutePlan[]) => routes.length;

/** Inline confirmation shared by route and folder deletion. */
const ConfirmDelete = (props: { label: string; onConfirm: () => void; onCancel: () => void }) => {
  const { t } = useI18n();

  return (
    <div class="flex flex-wrap items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-2 py-1.5">
      <span class="text-xs text-destructive">{props.label}</span>
      <Button type="button" size="xs" variant="outline" onClick={() => props.onConfirm()}>
        {t("library.confirmDelete")}
      </Button>
      <Button type="button" size="xs" variant="ghost" onClick={() => props.onCancel()}>
        {t(CANCEL_LABEL)}
      </Button>
    </div>
  );
};

const RouteRow = (props: {
  route: RoutePlan;
  folders: RouteFolder[];
  onOpenRoute: () => void;
  onUseInChat: () => void;
  isInChatContext: (routeId: string) => boolean;
}) => {
  const { t } = useI18n();
  const workspace = useRouteWorkspace();
  const [confirmingDelete, setConfirmingDelete] = createSignal(false);

  const folderValue = () => props.route.folderId ?? NO_FOLDER;

  return (
    <li class="flex flex-col gap-2 rounded-lg border bg-muted/30 p-2.5">
      <div class="flex flex-wrap items-start justify-between gap-2">
        <div class="flex min-w-0 flex-col gap-1">
          <span class="truncate text-sm font-medium">{props.route.name}</span>
          <div class="flex flex-wrap items-center gap-1.5">
            <Badge variant="outline">
              {t("library.pointCount", { count: props.route.points.length })}
            </Badge>
            <Badge variant={props.route.done ? "secondary" : "outline"}>
              {props.route.done ? t("library.badges.done") : t("library.badges.notDone")}
            </Badge>
            <Badge variant={props.route.visible ? "secondary" : "outline"}>
              {props.route.visible ? t("library.badges.visible") : t("library.badges.hidden")}
            </Badge>
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-end gap-1">
          <Show when={!props.isInChatContext(props.route.id)}>
            <Button
              type="button"
              size="xs"
              variant="secondary"
              aria-label={t("library.useInChat", { name: props.route.name })}
              onClick={() => props.onUseInChat()}
            >
              {t("library.useInChatLabel")}
            </Button>
          </Show>
          <Button
            type="button"
            size="xs"
            variant="outline"
            aria-label={t("library.edit", { name: props.route.name })}
            onClick={() => {
              workspace.openRoute(props.route);
              props.onOpenRoute();
            }}
          >
            {t("library.editLabel")}
          </Button>
          <Button
            type="button"
            size="xs"
            variant="ghost"
            aria-label={
              props.route.visible
                ? t("library.hide", { name: props.route.name })
                : t("library.show", { name: props.route.name })
            }
            onClick={() => void workspace.setRouteVisibility(props.route.id, !props.route.visible)}
          >
            {props.route.visible ? t("library.hideLabel") : t("library.showLabel")}
          </Button>
          <Button
            type="button"
            size="xs"
            variant="ghost"
            aria-label={
              props.route.done
                ? t("library.markNotDone", { name: props.route.name })
                : t("library.markDone", { name: props.route.name })
            }
            onClick={() => void workspace.setRouteDone(props.route.id, !props.route.done)}
          >
            {props.route.done ? t("library.markNotDoneLabel") : t("library.markDoneLabel")}
          </Button>
          <Button
            type="button"
            size="xs"
            variant="outline"
            aria-label={t("library.deleteRoute", { name: props.route.name })}
            onClick={() => setConfirmingDelete(true)}
          >
            {t("library.deleteLabel")}
          </Button>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <Select
          value={folderValue()}
          onValueChange={(value) =>
            void workspace.moveRouteToFolder(
              props.route.id,
              value === null || value === NO_FOLDER ? null : value,
            )
          }
        >
          <SelectTrigger
            size="sm"
            aria-label={t("library.moveToFolder", { name: props.route.name })}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NO_FOLDER}>{t("route.noFolder")}</SelectItem>
            <For each={props.folders} keyed={(folder) => folder.id}>
              {(folder) => <SelectItem value={folder().id}>{folder().name}</SelectItem>}
            </For>
          </SelectContent>
        </Select>
      </div>

      <Show when={confirmingDelete()}>
        <ConfirmDelete
          label={t("library.confirmDeleteRoute")}
          onCancel={() => setConfirmingDelete(false)}
          onConfirm={() => {
            setConfirmingDelete(false);
            void workspace.deleteRoute(props.route.id);
          }}
        />
      </Show>
    </li>
  );
};

const FolderSection = (props: {
  section: FolderSectionData;
  folders: RouteFolder[];
  onOpenRoute: () => void;
  onUseInChat: (route: RoutePlan) => void;
  isInChatContext: (routeId: string) => boolean;
}) => {
  const { t } = useI18n();
  const workspace = useRouteWorkspace();
  const [renaming, setRenaming] = createSignal(false);
  const [name, setName] = createSignal("");
  const [confirmingDelete, setConfirmingDelete] = createSignal(false);

  const folder = () => props.section.folder;
  const allVisible = () =>
    props.section.routes.length > 0 && props.section.routes.every((route) => route.visible);

  const beginRename = () => {
    const current = folder();

    if (current) {
      setName(current.name);
      setRenaming(true);
    }
  };

  return (
    <section class="flex flex-col gap-2" aria-label={props.section.name}>
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex min-w-0 items-center gap-2">
          <h3 class="truncate text-sm font-semibold">{props.section.name}</h3>
          <Badge variant="outline">
            {t("library.routeCount", { count: routeCount(props.section.routes) })}
          </Badge>
        </div>

        <div class="flex flex-wrap items-center gap-1">
          <Show when={folder()}>
            {(current) => (
              <>
                <Button
                  type="button"
                  size="xs"
                  variant="ghost"
                  disabled={props.section.routes.length === 0}
                  onClick={() => void workspace.setFolderVisibility(current().id, !allVisible())}
                >
                  {allVisible() ? t("library.hideAll") : t("library.showAll")}
                </Button>
                <Button
                  type="button"
                  size="xs"
                  variant="ghost"
                  aria-label={t("library.renameFolder", { name: current().name })}
                  onClick={beginRename}
                >
                  ✎
                </Button>
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  aria-label={t("library.deleteFolder", { name: current().name })}
                  onClick={() => setConfirmingDelete(true)}
                >
                  ×
                </Button>
              </>
            )}
          </Show>
        </div>
      </div>

      <Show when={renaming() && folder()}>
        {(current) => (
          <form
            class="flex flex-wrap items-end gap-2 rounded-lg border bg-muted/30 p-2"
            onSubmit={(event) => {
              event.preventDefault();
              const nextName = name().trim();

              if (nextName.length > 0) {
                void workspace.renameFolder(current().id, nextName);
              }

              setRenaming(false);
            }}
          >
            <div class="flex min-w-40 flex-1 flex-col gap-1">
              <Label for={`folder-rename-${current().id}`}>{t("library.folderName")}</Label>
              <Input
                id={`folder-rename-${current().id}`}
                value={name()}
                onValueChange={setName}
                autofocus
              />
            </div>
            <Button type="submit" size="sm">
              {t("route.save")}
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setRenaming(false)}>
              {t(CANCEL_LABEL)}
            </Button>
          </form>
        )}
      </Show>

      <Show when={confirmingDelete() && folder()}>
        {(current) => (
          <ConfirmDelete
            label={t("library.confirmDeleteFolder")}
            onCancel={() => setConfirmingDelete(false)}
            onConfirm={() => {
              setConfirmingDelete(false);
              void workspace.deleteFolder(current().id);
            }}
          />
        )}
      </Show>

      <Show
        when={props.section.routes.length > 0}
        fallback={<p class="text-sm text-muted-foreground">{t("library.emptyFolder")}</p>}
      >
        <ul class="flex flex-col gap-2">
          <For each={props.section.routes} keyed={(route) => route.id}>
            {(route) => (
              <RouteRow
                route={route()}
                folders={props.folders}
                onOpenRoute={props.onOpenRoute}
                onUseInChat={() => props.onUseInChat(route())}
                isInChatContext={props.isInChatContext}
              />
            )}
          </For>
        </ul>
      </Show>
    </section>
  );
};

const NewFolderForm = () => {
  const { t } = useI18n();
  const workspace = useRouteWorkspace();
  const [open, setOpen] = createSignal(false);
  const [name, setName] = createSignal("");

  const close = () => {
    setName("");
    setOpen(false);
  };

  return (
    <Show
      when={open()}
      fallback={
        <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}>
          {t("library.newFolder")}
        </Button>
      }
    >
      <form
        class="flex flex-wrap items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const nextName = name().trim();

          if (nextName.length > 0) {
            void workspace.createFolder(nextName);
          }

          close();
        }}
      >
        <div class="flex min-w-40 flex-1 flex-col gap-1">
          <Label for="new-folder-name">{t("library.folderName")}</Label>
          <Input
            id="new-folder-name"
            value={name()}
            placeholder={t("library.folderNamePlaceholder")}
            onValueChange={setName}
            autofocus
          />
        </div>
        <Button type="submit" size="sm" disabled={name().trim().length === 0}>
          {t("library.createFolder")}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={close}>
          {t(CANCEL_LABEL)}
        </Button>
      </form>
    </Show>
  );
};

const RouteLibraryBody = (props: {
  onOpenRoute: () => void;
  onNewRoute: () => void;
  onUseInChat: (route: RoutePlan) => void;
  isInChatContext: (routeId: string) => boolean;
}) => {
  const { t } = useI18n();
  const workspace = useRouteWorkspace();

  const sections = createMemo<FolderSectionData[]>(() => {
    const routes = workspace.routes();
    const folders = workspace.folders();
    const folderIds = new Set(folders.map((folder) => folder.id));
    const byFolder = new Map<string, RoutePlan[]>();
    const ungrouped: RoutePlan[] = [];

    for (const route of routes) {
      if (route.folderId === null || !folderIds.has(route.folderId)) {
        ungrouped.push(route);
        continue;
      }

      const group = byFolder.get(route.folderId);

      if (group) {
        group.push(route);
      } else {
        byFolder.set(route.folderId, [route]);
      }
    }

    const grouped = folders.map<FolderSectionData>((folder) => ({
      id: folder.id,
      name: folder.name,
      folder,
      routes: byFolder.get(folder.id) ?? [],
    }));

    if (ungrouped.length > 0) {
      grouped.push({
        id: null,
        name: t("library.ungrouped"),
        folder: null,
        routes: ungrouped,
      });
    }

    return grouped;
  });

  const totalRoutes = createMemo(() => workspace.routes().length);
  const totalFolders = createMemo(() => workspace.folders().length);

  return (
    <div class="flex flex-col gap-4">
      <Show when={workspace.error()}>
        {(failure) => (
          <Alert variant="destructive">
            <AlertTitle>{t("library.error.title")}</AlertTitle>
            <AlertDescription>
              <p>{t("library.error.fallback")}</p>
              <p class="text-xs">{t("library.error.code", { code: failure().code })}</p>
              <Button
                type="button"
                size="xs"
                variant="outline"
                class="mt-2"
                onClick={() => workspace.clearError()}
              >
                {t(CANCEL_LABEL)}
              </Button>
            </AlertDescription>
          </Alert>
        )}
      </Show>

      <div class="flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" onClick={() => props.onNewRoute()}>
          {t("library.newRoute")}
        </Button>
        <NewFolderForm />
      </div>

      <Show
        when={totalRoutes() > 0 || totalFolders() > 0}
        fallback={<p class="text-sm text-muted-foreground">{t("library.empty")}</p>}
      >
        <div class="flex flex-col gap-5">
          <For each={sections()} keyed={(section) => section.id ?? "ungrouped"}>
            {(section) => (
              <FolderSection
                section={section()}
                folders={workspace.folders()}
                onOpenRoute={props.onOpenRoute}
                onUseInChat={props.onUseInChat}
                isInChatContext={props.isInChatContext}
              />
            )}
          </For>
        </div>
      </Show>
    </div>
  );
};

/**
 * Saved routes grouped into folders. The body suspends on the library memo, so
 * the card keeps its header visible while the list loads and shows a retry when
 * the gateway fails.
 */
export const RouteLibraryPanel = (props: {
  onOpenRoute: () => void;
  onNewRoute: () => void;
  onUseInChat: (route: RoutePlan) => void;
  isInChatContext: (routeId: string) => boolean;
}) => {
  const { t } = useI18n();

  return (
    <Card class="w-full">
      <CardHeader>
        <CardTitle>{t("library.title")}</CardTitle>
        <CardDescription>{t("library.description")}</CardDescription>
      </CardHeader>

      <CardContent>
        <Errored
          fallback={(error, reset) => (
            <Alert variant="destructive">
              <AlertTitle>{t("library.error.title")}</AlertTitle>
              <AlertDescription>
                <p>{t("library.error.fallback")}</p>
                <p class="text-xs">{String(error())}</p>
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  class="mt-2"
                  onClick={() => reset()}
                >
                  {t("library.error.retry")}
                </Button>
              </AlertDescription>
            </Alert>
          )}
        >
          <Loading
            fallback={
              <p role="status" class="text-sm text-muted-foreground">
                {t("library.loading")}
              </p>
            }
          >
            <RouteLibraryBody
              onOpenRoute={props.onOpenRoute}
              onNewRoute={props.onNewRoute}
              onUseInChat={props.onUseInChat}
              isInChatContext={props.isInChatContext}
            />
          </Loading>
        </Errored>
      </CardContent>
    </Card>
  );
};
