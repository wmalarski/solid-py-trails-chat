import { Alert, AlertDescription, AlertTitle } from "@app/ui/alert";
import { Badge } from "@app/ui/badge";
import { Button } from "@app/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@app/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@app/ui/collapsible";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@app/ui/dropdown-menu";
import { ChevronDown, EllipsisVertical } from "@app/ui/icons";
import { Input } from "@app/ui/input";
import { Label } from "@app/ui/label";
import { ScrollArea } from "@app/ui/scroll-area";
import { createMemo, createSignal, Errored, For, Loading, Show } from "solid-js";

import { useChatRouteSelection } from "~/features/chat/client/chat-route-selection";
import { ShowOnMapButton } from "~/features/map/client/view/show-on-map-button";
import { useRouteWorkspace } from "~/features/route-planner/client/workspace/route-workspace-context";
import type { RouteFolder, RoutePlan } from "~/features/route-planner/worker/contract";
import { useWorkspaceTab } from "~/features/workspace/client/workspace-tab-context";
import { useI18n } from "~/integrations/i18n";

import { FolderDeleteDialog } from "./folder-delete-dialog";
import { RouteDeleteDialog } from "./route-delete-dialog";
import { RoutePointList } from "./route-point-list";

const NO_FOLDER = "none";
const CANCEL_LABEL = "library.cancel";
const DELETE_LABEL = "library.deleteLabel";

type FolderSectionData = {
  id: string | null;
  name: string;
  folder: RouteFolder | null;
  routes: RoutePlan[];
};

const routeCount = (routes: readonly RoutePlan[]) => routes.length;

/**
 * The row's top-right actions and the delete confirmation they open. Keeping
 * the toolbar and its dialog together means the row only lays them out.
 */
const RouteRowActions = (props: { route: RoutePlan; folders: RouteFolder[] }) => {
  const { t } = useI18n();
  const workspace = useRouteWorkspace();
  const chatRoutes = useChatRouteSelection();
  const { setTab } = useWorkspaceTab();
  const [confirmingDelete, setConfirmingDelete] = createSignal(false);

  const folderValue = () => props.route.folderId ?? NO_FOLDER;
  const isInChatContext = () => chatRoutes.selected().some((route) => route.id === props.route.id);

  const openInPlanner = () => {
    workspace.openRoute(props.route);
    setTab("planner");
  };

  const useInChat = () => {
    chatRoutes.addRoute(props.route);
    setTab("chat");
  };

  const changeFolder = (value: string) => {
    void workspace.moveRouteToFolder(props.route.id, value === NO_FOLDER ? null : value);
  };

  return (
    <>
      <div class="flex shrink-0 items-center gap-1">
        <ShowOnMapButton name={props.route.name} points={props.route.points} />
        <Button
          type="button"
          size="xs"
          variant="outline"
          aria-label={t("library.edit", { name: props.route.name })}
          onClick={openInPlanner}
        >
          {t("library.editLabel")}
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={(triggerProps) => (
              <Button
                {...triggerProps}
                size="icon-xs"
                variant="outline"
                aria-label={t("library.moreActions", { name: props.route.name })}
              />
            )}
          >
            <EllipsisVertical aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <Show when={!isInChatContext()}>
              <DropdownMenuItem value="use-in-chat" onSelect={useInChat}>
                {t("library.useInChatLabel")}
              </DropdownMenuItem>
            </Show>
            <DropdownMenuItem
              value="toggle-visibility"
              onSelect={() =>
                void workspace.setRouteVisibility(props.route.id, !props.route.visible)
              }
            >
              {props.route.visible ? t("library.hideLabel") : t("library.showLabel")}
            </DropdownMenuItem>
            <DropdownMenuItem
              value="toggle-done"
              onSelect={() => void workspace.setRouteDone(props.route.id, !props.route.done)}
            >
              {props.route.done ? t("library.markNotDoneLabel") : t("library.markDoneLabel")}
            </DropdownMenuItem>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>{t("library.changeFolder")}</DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                <DropdownMenuRadioGroup value={folderValue()} onValueChange={changeFolder}>
                  <DropdownMenuRadioItem value={NO_FOLDER}>
                    {t("route.noFolder")}
                  </DropdownMenuRadioItem>
                  <For each={props.folders} keyed={(folder) => folder.id}>
                    {(folder) => (
                      <DropdownMenuRadioItem value={folder().id}>
                        {folder().name}
                      </DropdownMenuRadioItem>
                    )}
                  </For>
                </DropdownMenuRadioGroup>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              value="delete"
              variant="destructive"
              onSelect={() => setConfirmingDelete(true)}
            >
              {t(DELETE_LABEL)}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <RouteDeleteDialog
        route={props.route}
        open={confirmingDelete()}
        onOpenChange={setConfirmingDelete}
      />
    </>
  );
};

const RouteRow = (props: { route: RoutePlan; folders: RouteFolder[] }) => {
  const { t } = useI18n();

  return (
    <li class="flex flex-col gap-2 rounded-lg border bg-muted/30 p-2.5">
      <div class="flex min-w-0 items-center justify-between gap-2">
        <span class="min-w-0 truncate text-sm font-medium">{props.route.name}</span>
        <RouteRowActions route={props.route} folders={props.folders} />
      </div>

      <div class="flex flex-col gap-1">
        <div class="flex flex-wrap items-center gap-1.5">
          <Badge variant={props.route.done ? "secondary" : "outline"}>
            {props.route.done ? t("library.badges.done") : t("library.badges.notDone")}
          </Badge>
          <Badge variant={props.route.visible ? "secondary" : "outline"}>
            {props.route.visible ? t("library.badges.visible") : t("library.badges.hidden")}
          </Badge>
        </div>
        <RoutePointList points={props.route.points} />
      </div>
    </li>
  );
};

const FolderSection = (props: { section: FolderSectionData; folders: RouteFolder[] }) => {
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
      <Collapsible defaultOpen class="gap-2">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h3 class="flex min-w-0 items-center">
            <CollapsibleTrigger
              render={(triggerProps) => (
                <Button
                  {...triggerProps}
                  variant="ghost"
                  size="xs"
                  class="group/trigger min-w-0 gap-1.5 px-2"
                />
              )}
            >
              <ChevronDown
                aria-hidden="true"
                class="transition-transform group-aria-expanded/trigger:rotate-180"
              />
              <span class="truncate text-sm font-semibold">{props.section.name}</span>
              <Badge variant="outline">
                {t("library.routeCount", { count: routeCount(props.section.routes) })}
              </Badge>
            </CollapsibleTrigger>
          </h3>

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

        <FolderDeleteDialog
          folder={folder()}
          open={confirmingDelete()}
          onOpenChange={setConfirmingDelete}
        />

        <CollapsibleContent class="flex flex-col gap-2">
          <Show
            when={props.section.routes.length > 0}
            fallback={<p class="text-sm text-muted-foreground">{t("library.emptyFolder")}</p>}
          >
            <ul class="flex flex-col gap-2">
              <For each={props.section.routes} keyed={(route) => route.id}>
                {(route) => <RouteRow route={route()} folders={props.folders} />}
              </For>
            </ul>
          </Show>
        </CollapsibleContent>
      </Collapsible>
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

const RouteLibraryBody = () => {
  const { t } = useI18n();
  const workspace = useRouteWorkspace();
  const { setTab } = useWorkspaceTab();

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
    <div class="flex flex-col gap-4 pe-3">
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
        <Button
          type="button"
          size="sm"
          onClick={() => {
            workspace.newDraft();
            setTab("planner");
          }}
        >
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
            {(section) => <FolderSection section={section()} folders={workspace.folders()} />}
          </For>
        </div>
      </Show>
    </div>
  );
};

/**
 * Saved routes grouped into folders. The body suspends on the library memo, so
 * the card keeps its header visible while the list loads and shows a retry when
 * the gateway fails. The row actions read the tab and chat-selection contexts
 * directly, so the panel needs no callbacks threaded down from the app shell.
 */
export const RouteLibraryPanel = () => {
  const { t } = useI18n();

  return (
    <Card class="min-h-0 w-full flex-1">
      <CardHeader>
        <CardTitle>{t("library.title")}</CardTitle>
        <CardDescription>{t("library.description")}</CardDescription>
      </CardHeader>

      <CardContent class="flex min-h-0 flex-1 flex-col">
        <ScrollArea type="auto" class="min-h-0 flex-1">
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
              <RouteLibraryBody />
            </Loading>
          </Errored>
        </ScrollArea>
      </CardContent>
    </Card>
  );
};
