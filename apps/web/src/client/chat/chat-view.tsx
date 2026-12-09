import type { ChatMessage } from "@app/contracts";
import { Alert, AlertDescription, AlertTitle } from "@app/ui/alert";
import { Badge } from "@app/ui/badge";
import { Button } from "@app/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@app/ui/card";
import { cn } from "@app/ui/cn";
import { Input } from "@app/ui/input";
import { Label } from "@app/ui/label";
import { Spinner } from "@app/ui/spinner";
import { For, Show, createSignal } from "solid-js";
import { useI18n } from "../integrations/i18n";
import { useHonoClientContext } from "../integrations/hono-client/hono-client-context";
import { streamChat } from "./chat-client";

export const ChatView = () => {
  const { t } = useI18n();
  const honoClient = useHonoClientContext();
  const [messages, setMessages] = createSignal<ChatMessage[]>([]);
  const [draft, setDraft] = createSignal("");
  const [pending, setPending] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);

  const send = async (event: SubmitEvent) => {
    event.preventDefault();

    const content = draft().trim();
    if (content.length === 0 || pending()) {
      return;
    }

    const history: ChatMessage[] = [...messages(), { role: "user", content }];
    setDraft("");
    setError(null);
    setPending(true);
    setMessages([...history, { role: "assistant", content: "" }]);

    try {
      await streamChat(honoClient, { messages: history }, (chatEvent) => {
        if (chatEvent.type === "delta") {
          setMessages((current) =>
            current.map((message, index) =>
              index === current.length - 1
                ? { ...message, content: message.content + chatEvent.text }
                : message,
            ),
          );
        } else if (chatEvent.type === "error") {
          setError(chatEvent.message);
        }
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("chat.error.fallback"));
    } finally {
      setPending(false);
    }
  };

  return (
    <Card class="w-full">
      <CardHeader>
        <CardTitle>{t("chat.title")}</CardTitle>
        <CardDescription>{t("chat.description")}</CardDescription>
      </CardHeader>

      <CardContent class="flex flex-col gap-4">
        <Show when={messages().length === 0}>
          <p class="text-sm text-muted-foreground">{t("chat.empty")}</p>
        </Show>

        <ol class="flex max-h-[55dvh] min-h-64 flex-col gap-3 overflow-y-auto pr-1">
          <For each={messages()}>
            {(message) => (
              <li
                class={cn("flex flex-col", message.role === "user" ? "items-end" : "items-start")}
              >
                <div
                  class={cn(
                    "max-w-[85%] rounded-xl border px-4 py-3",
                    message.role === "user"
                      ? "border-primary/30 bg-primary text-primary-foreground"
                      : "bg-muted text-foreground",
                  )}
                >
                  <Badge
                    variant="ghost"
                    class="mb-2 px-0 text-[0.65rem] tracking-wider uppercase opacity-70"
                  >
                    {t(message.role === "user" ? "chat.role.user" : "chat.role.assistant")}
                  </Badge>
                  <p class="whitespace-pre-wrap text-sm">{message.content || "…"}</p>
                </div>
              </li>
            )}
          </For>
        </ol>

        <Show when={error()}>
          {(message) => (
            <Alert variant="destructive">
              <AlertTitle>{t("chat.error.title")}</AlertTitle>
              <AlertDescription>{message()}</AlertDescription>
            </Alert>
          )}
        </Show>
      </CardContent>

      <CardFooter>
        <form class="flex w-full items-end gap-2" onSubmit={send}>
          <Label for="chat-draft" class="sr-only">
            {t("chat.input.label")}
          </Label>
          <Input
            id="chat-draft"
            class="flex-1"
            value={draft()}
            onInput={(event) => setDraft(event.currentTarget.value)}
            placeholder={t("chat.input.placeholder")}
            autocomplete="off"
          />
          <Button type="submit" disabled={pending()}>
            <Show when={pending()}>
              <Spinner data-icon="inline-start" />
            </Show>
            {pending() ? t("chat.sending") : t("chat.send")}
          </Button>
        </form>
      </CardFooter>
    </Card>
  );
};
