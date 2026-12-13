import "./styles.css";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@app/ui/tabs";
import { createSignal } from "solid-js";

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
  const [tab, setTab] = createSignal<WorkspaceTab>("chat");

  return (
    <main class="min-h-dvh">
      <div class="lg:flex lg:h-dvh">
        <section class="flex flex-col gap-8 px-4 py-10 sm:px-6 lg:h-full lg:min-h-0 lg:w-[32rem] lg:shrink-0 lg:overflow-y-auto lg:border-r lg:border-border lg:px-8">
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
            <TabsList aria-label={t("tabs.label")} class="w-full">
              <TabsTrigger value="chat">{t("tabs.chat")}</TabsTrigger>
              <TabsTrigger value="planner">{t("tabs.planner")}</TabsTrigger>
              <TabsTrigger value="routes">{t("tabs.routes")}</TabsTrigger>
            </TabsList>

            {/* All panels stay mounted so switching tabs keeps the chat transcript
                and the current route draft. `hidden` wins over the panel's flex
                layout and `data-[selected]:flex` shows only the active panel, so
                the outgoing panel never paints beside the incoming one while the
                tabs primitive plays its exit step. */}
            <TabsContent
              value="chat"
              keepMounted
              class="hidden flex-col gap-6 data-[selected]:flex"
            >
              <ChatView />
            </TabsContent>

            <TabsContent
              value="planner"
              keepMounted
              class="hidden flex-col gap-6 data-[selected]:flex"
            >
              <RoutePlannerPanel />
            </TabsContent>

            <TabsContent
              value="routes"
              keepMounted
              class="hidden flex-col gap-6 data-[selected]:flex"
            >
              <RouteLibraryPanel
                onOpenRoute={() => setTab("planner")}
                onNewRoute={() => {
                  workspace.newDraft();
                  setTab("planner");
                }}
              />
            </TabsContent>
          </Tabs>
        </section>

        <section class="px-4 pb-8 sm:px-6 lg:h-full lg:min-h-0 lg:min-w-0 lg:flex-1 lg:p-4">
          <TrailMap class="h-[60dvh] min-h-80 lg:h-full" />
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
          <AppShell />
        </RouteWorkspaceProvider>
      </HonoClientContextProvider>
    </I18nContextProvider>
  );
}
