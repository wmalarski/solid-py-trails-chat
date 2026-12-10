import { I18nContextProvider, useI18n } from "./client/integrations/i18n";
import { HonoClientContextProvider } from "./client/integrations/hono-client/hono-client-context";
import { ChatView } from "./client/chat/chat-view";
import "./client/styles.css";

function AppShell() {
  const { t } = useI18n();

  return (
    <main class="mx-auto flex min-h-dvh w-full max-w-3xl flex-col gap-8 px-4 py-12 sm:py-16">
      <header class="flex flex-col gap-2">
        <h1 class="text-3xl font-semibold tracking-tight sm:text-4xl">{t("app.title")}</h1>
        <p class="text-muted-foreground">{t("app.tagline")}</p>
      </header>
      <ChatView />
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
