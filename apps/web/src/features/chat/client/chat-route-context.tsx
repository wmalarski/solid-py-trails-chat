import { Alert, AlertDescription, AlertTitle } from "@app/ui/alert";
import { Button } from "@app/ui/button";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@app/ui/combobox";
import { Label } from "@app/ui/label";
import { Errored, For, Loading, Show } from "solid-js";

import { ShowOnMapButton } from "~/features/map/client/view/show-on-map-button";
import { RoutePointList } from "~/features/route-planner/client/panels/route-point-list";
import { useRouteWorkspace } from "~/features/route-planner/client/workspace/route-workspace-context";
import type { RoutePlan } from "~/features/route-planner/worker/contract";
import { useI18n } from "~/integrations/i18n";

const INPUT_ID = "chat-route-context";

/**
 * The route library's saved routes as a multi-select combobox. The selection is
 * controlled by the chat view, which keeps the chosen route snapshots so a
 * question still carries its context after the library is reloaded.
 */
const RouteCombobox = (props: {
  selected: RoutePlan[];
  onChange: (routes: RoutePlan[]) => void;
}) => {
  const { t } = useI18n();
  const workspace = useRouteWorkspace();

  const routes = () => workspace.routes();
  const selectedIds = () => props.selected.map((route) => route.id);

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
          <For each={routes()}>
            {(route) => (
              <ComboboxItem value={route.id} label={route.name}>
                {route.name}
              </ComboboxItem>
            )}
          </For>
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
};

const SelectedRouteList = (props: {
  selected: RoutePlan[];
  onChange: (routes: RoutePlan[]) => void;
}) => {
  const { t } = useI18n();

  return (
    <Show when={props.selected.length > 0}>
      <div class="flex flex-col gap-1.5">
        <p class="text-xs font-medium text-muted-foreground">{t("chat.context.selected")}</p>
        <ul aria-label={t("chat.context.selected")} class="flex flex-col gap-1.5">
          <For each={props.selected}>
            {(route) => (
              <li class="flex flex-col gap-1.5 rounded-lg border bg-muted/30 px-2.5 py-1.5">
                <div class="flex items-start justify-between gap-2">
                  <span class="min-w-0 truncate text-sm font-medium">{route.name}</span>
                  <div class="flex shrink-0 items-center gap-1">
                    <ShowOnMapButton name={route.name} points={route.points} />
                    <Button
                      type="button"
                      size="icon-xs"
                      variant="ghost"
                      aria-label={t("chat.context.remove", { name: route.name })}
                      onClick={() =>
                        props.onChange(
                          props.selected.filter((candidate) => candidate.id !== route.id),
                        )
                      }
                    >
                      ×
                    </Button>
                  </div>
                </div>
                <RoutePointList points={route.points} />
              </li>
            )}
          </For>
        </ul>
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

  return (
    <section class="flex flex-col gap-2" aria-label={t("chat.context.label")}>
      <div class="flex flex-col gap-1.5">
        <Label for={INPUT_ID}>{t("chat.context.label")}</Label>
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
    </section>
  );
};
