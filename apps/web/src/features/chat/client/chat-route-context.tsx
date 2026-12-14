import { Alert, AlertDescription, AlertTitle } from "@app/ui/alert";
import { Button } from "@app/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@app/ui/collapsible";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxInput,
  ComboboxItem,
  ComboboxLabel,
  ComboboxList,
  ComboboxSeparator,
} from "@app/ui/combobox";
import { ChevronDown } from "@app/ui/icons";
import { Label } from "@app/ui/label";
import { ScrollArea } from "@app/ui/scroll-area";
import { createMemo, Errored, For, Loading, Show } from "solid-js";

import { ShowOnMapButton } from "~/features/map/client/view/show-on-map-button";
import { RoutePointList } from "~/features/route-planner/client/panels/route-point-list";
import { useRouteWorkspace } from "~/features/route-planner/client/workspace/route-workspace-context";
import type { RoutePlan } from "~/features/route-planner/worker/contract";
import { useWorkspaceTab } from "~/features/workspace/client/workspace-tab-context";
import { useI18n } from "~/integrations/i18n";

const INPUT_ID = "chat-route-context";

type RouteGroup = {
  id: string | null;
  name: string;
  routes: RoutePlan[];
};

/** One folder's option group inside the route combobox. */
const RouteGroupOptions = (props: { group: RouteGroup }) => (
  <ComboboxGroup>
    <ComboboxLabel>{props.group.name}</ComboboxLabel>
    <For each={props.group.routes}>
      {(route) => (
        <ComboboxItem value={route.id} label={route.name}>
          {route.name}
        </ComboboxItem>
      )}
    </For>
  </ComboboxGroup>
);

/**
 * The route library's saved routes as a multi-select combobox, grouped by
 * folder. The selection is controlled by the chat view, which keeps the chosen
 * route snapshots so a question still carries its context after the library is
 * reloaded.
 */
const RouteCombobox = (props: {
  selected: RoutePlan[];
  onChange: (routes: RoutePlan[]) => void;
}) => {
  const { t } = useI18n();
  const workspace = useRouteWorkspace();

  const routes = () => workspace.routes();
  const selectedIds = () => props.selected.map((route) => route.id);

  const groups = createMemo<RouteGroup[]>(() => {
    const folders = workspace.folders();
    const folderIds = new Set(folders.map((folder) => folder.id));
    const byFolder = new Map<string, RoutePlan[]>();
    const ungrouped: RoutePlan[] = [];

    for (const route of routes()) {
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

    const grouped = folders.flatMap<RouteGroup>((folder) => {
      const folderRoutes = byFolder.get(folder.id);
      return folderRoutes ? [{ id: folder.id, name: folder.name, routes: folderRoutes }] : [];
    });

    if (ungrouped.length > 0) {
      grouped.push({ id: null, name: t("library.ungrouped"), routes: ungrouped });
    }

    return grouped;
  });

  const labelFor = (routeId: string) =>
    routes().find((route) => route.id === routeId)?.name ?? routeId;

  const select = (routeIds: string[]) => {
    const byId = new Map(routes().map((route) => [route.id, route]));

    props.onChange(
      routeIds.flatMap((routeId) => {
        const route = byId.get(routeId);
        return route ? [route] : [];
      }),
    );
  };

  return (
    <Combobox multiple value={selectedIds()} onValueChange={select} itemToLabel={labelFor}>
      <ComboboxInput
        id={INPUT_ID}
        class="w-full"
        placeholder={t("chat.context.placeholder")}
        showClear={selectedIds().length > 0}
      />
      <ComboboxContent>
        <ComboboxEmpty>{t("chat.context.empty")}</ComboboxEmpty>
        <ComboboxList>
          <For each={groups()}>
            {(group, index) => (
              <>
                <Show when={index() > 0}>
                  <ComboboxSeparator />
                </Show>
                <RouteGroupOptions group={group} />
              </>
            )}
          </For>
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
};

/** One selected route: its name, map/planner actions, and point summary. */
const SelectedRouteRow = (props: { route: RoutePlan; onRemove: () => void }) => {
  const { t } = useI18n();
  const workspace = useRouteWorkspace();
  const { setTab } = useWorkspaceTab();

  const openInPlanner = () => {
    workspace.openRoute(props.route);
    setTab("planner");
  };

  return (
    <li class="flex flex-col gap-1.5 rounded-lg border bg-muted/30 px-2.5 py-1.5">
      <div class="flex items-start justify-between gap-2">
        <span class="min-w-0 truncate text-sm font-medium">{props.route.name}</span>
        <div class="flex shrink-0 items-center gap-1">
          <ShowOnMapButton name={props.route.name} points={props.route.points} />
          <Button
            type="button"
            size="xs"
            variant="outline"
            aria-label={t("chat.context.edit", { name: props.route.name })}
            onClick={openInPlanner}
          >
            {t("chat.context.editLabel")}
          </Button>
          <Button
            type="button"
            size="icon-xs"
            variant="outline"
            aria-label={t("chat.context.remove", { name: props.route.name })}
            onClick={props.onRemove}
          >
            ×
          </Button>
        </div>
      </div>
      <RoutePointList points={props.route.points} />
    </li>
  );
};

const SelectedRouteList = (props: {
  selected: RoutePlan[];
  onChange: (routes: RoutePlan[]) => void;
}) => {
  const { t } = useI18n();

  return (
    <Show when={props.selected.length > 0}>
      <div class="flex min-h-0 flex-col gap-1.5">
        <p class="text-xs font-medium text-muted-foreground">{t("chat.context.selected")}</p>
        <ScrollArea
          type="auto"
          class="[&>[data-slot=scroll-area-viewport]]:max-h-[min(16rem,40dvh)]"
        >
          <ul aria-label={t("chat.context.selected")} class="flex flex-col gap-1.5 pe-3">
            <For each={props.selected}>
              {(route) => (
                <SelectedRouteRow
                  route={route}
                  onRemove={() =>
                    props.onChange(props.selected.filter((candidate) => candidate.id !== route.id))
                  }
                />
              )}
            </For>
          </ul>
        </ScrollArea>
      </div>
    </Show>
  );
};

/** Route context for the next question: pick routes, then review them below. */
export const ChatRouteContextPicker = (props: {
  selected: RoutePlan[];
  onChange: (routes: RoutePlan[]) => void;
}) => {
  const { t } = useI18n();
  const selectedCount = () => props.selected.length;
  const label = () => t("chat.context.label");

  return (
    <section class="flex shrink-0 flex-col gap-2" aria-label={label()}>
      <Collapsible defaultOpen class="gap-2">
        <CollapsibleTrigger
          render={(triggerProps) => (
            <Button
              {...triggerProps}
              variant="ghost"
              size="sm"
              class="group/trigger w-full justify-between"
            />
          )}
        >
          <span class="truncate">{label()}</span>
          <span class="flex shrink-0 items-center gap-2">
            <Show when={selectedCount() > 0}>
              <span class="text-xs font-normal text-muted-foreground" aria-hidden="true">
                {t("chat.context.selectedCount", { count: selectedCount() })}
              </span>
            </Show>
            <ChevronDown
              aria-hidden="true"
              class="transition-transform group-aria-expanded/trigger:rotate-180"
            />
          </span>
        </CollapsibleTrigger>

        <CollapsibleContent class="flex flex-col gap-2">
          <div class="flex flex-col gap-1.5">
            <Label for={INPUT_ID} class="sr-only">
              {label()}
            </Label>
            <Errored
              fallback={
                <Alert variant="destructive">
                  <AlertTitle>{t("chat.context.error.title")}</AlertTitle>
                  <AlertDescription>{t("chat.context.error.fallback")}</AlertDescription>
                </Alert>
              }
            >
              <Loading
                fallback={
                  <p role="status" class="text-sm text-muted-foreground">
                    {t("chat.context.loading")}
                  </p>
                }
              >
                <RouteCombobox selected={props.selected} onChange={props.onChange} />
              </Loading>
            </Errored>
          </div>

          <SelectedRouteList selected={props.selected} onChange={props.onChange} />
        </CollapsibleContent>
      </Collapsible>
    </section>
  );
};
