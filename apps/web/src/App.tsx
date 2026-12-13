import "./styles.css";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@app/ui/tabs";
import { createSignal } from "solid-js";

import {
  ChatRouteSelectionProvider,
  useChatRouteSelection,
} from "./features/chat/client/chat-route-selection";
import { ChatView } from "./features/chat/client/chat-view";
import { TrailMap } from "./features/map/client/trail-map";
import { RouteLibraryPanel } from "./features/route-planner/client/route-library-panel";
import { RoutePlannerPanel } from "./features/route-planner/client/route-planner-panel";
import {
  RouteWorkspaceProvider,
  useRouteWorkspace,
} from "./features/route-planner/client/route-workspace-context";
import { HonoClientContextProvider } from "./integrations/hono-client/hono-client-context";
import { I18nContextProvider, useI18n } from "./integrations/i18n";

type WorkspaceTab = "chat" | "planner" | "routes";

function AppShell() {
  const { t } = useI18n();
  const workspace = useRouteWorkspace();
  const chatRoutes = useChatRouteSelection();
  const [tab, setTab] = createSignal<WorkspaceTab>("chat");

  return (
    // The workspace stays inside the viewport: only a tab panel scrolls, so the
    // page title, subtitle, and tab strip never leave the screen and the map
    // never reveals empty page below it.
    <main class="relative h-dvh overflow-hidden">
      <div class="flex h-full min-h-0 flex-col lg:flex-row">
        <section class="relative flex min-h-0 flex-1 flex-col gap-6 px-4 py-6 sm:px-6 lg:h-full lg:w-[32rem] lg:flex-none lg:border-r lg:border-border lg:px-8 lg:py-10">
          <header class="flex shrink-0 flex-col gap-2">
            <h1 class="text-3xl font-semibold tracking-tight sm:text-4xl">{t("app.title")}</h1>
            <p class="text-muted-foreground">{t("app.tagline")}</p>
          </header>

          <Tabs
            value={tab()}
            onValueChange={(value) => {
              if (value === "chat" || value === "planner" || value === "routes") {
                setTab(value);
              }
            }}
            class="flex min-h-0 flex-1 flex-col gap-4"
          >
            <TabsList aria-label={t("tabs.label")} class="w-full shrink-0">
              <TabsTrigger value="chat">{t("tabs.chat")}</TabsTrigger>
              <TabsTrigger value="planner">{t("tabs.planner")}</TabsTrigger>
              <TabsTrigger value="routes">{t("tabs.routes")}</TabsTrigger>
            </TabsList>

            {/* All panels stay mounted so switching tabs keeps the chat transcript
                and the current route draft. `hidden` wins over the panel's layout
                and `data-[selected]:block` shows only the active panel, so the
                outgoing panel never paints beside the incoming one while the
                tabs primitive plays its exit step. The selected panel is the
                scroll container, which keeps the tab strip fixed above it. */}
            <TabsContent
              value="chat"
              keepMounted
              class="hidden min-h-0 flex-1 overflow-y-auto overscroll-contain data-[selected]:block"
            >
              <ChatView />
            </TabsContent>

            <TabsContent
              value="planner"
              keepMounted
              class="hidden min-h-0 flex-1 overflow-y-auto overscroll-contain data-[selected]:block"
            >
              <RoutePlannerPanel />
            </TabsContent>

            <TabsContent
              value="routes"
              keepMounted
              class="hidden min-h-0 flex-1 overflow-y-auto overscroll-contain data-[selected]:block"
            >
              <RouteLibraryPanel
                onOpenRoute={() => setTab("planner")}
                onNewRoute={() => {
                  workspace.newDraft();
                  setTab("planner");
                }}
                onUseInChat={(route) => {
                  chatRoutes.addRoute(route);
                  setTab("chat");
                }}
                isInChatContext={(routeId) =>
                  chatRoutes.selected().some((route) => route.id === routeId)
                }
              />
            </TabsContent>
          </Tabs>
        </section>

        <section class="h-[40dvh] min-h-0 shrink-0 px-4 pb-4 sm:px-6 lg:h-full lg:min-w-0 lg:flex-1 lg:p-4">
          <TrailMap class="h-full min-h-0" />
        </section>
      </div>
    </main>
  );
}

export default function App() {
  return (
    <I18nContextProvider>
      <HonoClientContextProvider>
        <RouteWorkspaceProvider>
          <ChatRouteSelectionProvider>
            <AppShell />
          </ChatRouteSelectionProvider>
        </RouteWorkspaceProvider>
      </HonoClientContextProvider>
    </I18nContextProvider>
  );
}
