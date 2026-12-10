import { I18nContextProvider, useI18n } from "./client/integrations/i18n";
import { HonoClientContextProvider } from "./client/integrations/hono-client/hono-client-context";
import { ChatView } from "./client/chat/chat-view";
import { TrailMap } from "./client/map/trail-map";
import "./client/styles.css";

function AppShell() {
  const { t } = useI18n();

  return (
    <main class="min-h-dvh">
      <div class="lg:flex lg:h-dvh">
        <section class="flex flex-col gap-8 px-4 py-10 sm:px-6 lg:h-full lg:min-h-0 lg:w-[32rem] lg:shrink-0 lg:overflow-y-auto lg:border-r lg:border-border lg:px-8">
          <header class="flex shrink-0 flex-col gap-2">
            <h1 class="text-3xl font-semibold tracking-tight sm:text-4xl">{t("app.title")}</h1>
            <p class="text-muted-foreground">{t("app.tagline")}</p>
          </header>
          <ChatView />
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
        <AppShell />
      </HonoClientContextProvider>
    </I18nContextProvider>
  );
}
