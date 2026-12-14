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
import { ScrollArea } from "@app/ui/scroll-area";
import { Spinner } from "@app/ui/spinner";
import { createProjection, createSignal, For, onCleanup, Show } from "solid-js";

import type { ChatMessage, ChatRequest, ChatRoute } from "~/features/chat/worker/contract";
import type { RoutePlan } from "~/features/route-planner/worker/contract";
import { useHonoClientContext } from "~/integrations/hono-client/hono-client-context";
import { useI18n } from "~/integrations/i18n";

import { streamChatEvents } from "./chat-client";
import { ChatRouteContextPicker } from "./chat-route-context";
import { useChatRouteSelection } from "./chat-route-selection";

/** A transcript row. The `id` keeps `<For>` rows stable while a reply streams. */
type ChatEntry = ChatMessage & { id: number };

/** Everything the screen derives from the last submitted question. */
type ChatState = {
  entries: ChatEntry[];
  /** True from submit until the stream closes; drives the send button. */
  streaming: boolean;
  /** The failure to show, if the last answer did not finish cleanly. */
  error: { message: string | null } | null;
};

type Ask = { id: number; text: string; routes: ChatRoute[] };

/** The wire shape of a selected route: only what the model needs to answer. */
const toChatRoute = (route: RoutePlan): ChatRoute => ({
  id: route.id,
  name: route.name,
  done: route.done,
  points: route.points.map(({ name, detail, kind, coordinates }) => ({
    name,
    detail,
    kind,
    coordinates,
  })),
});

const chatRequestFor = (entries: ChatEntry[], routes: ChatRoute[]): ChatRequest => {
  const messages = entries
    .slice(0, -1)
    .filter((entry) => entry.content.length > 0)
    .map(({ role, content }) => ({ role, content }));

  return routes.length > 0 ? { messages, routes } : { messages };
};

/** One message bubble, aligned by the role that sent it. */
const ChatEntryRow = (props: { entry: ChatEntry }) => {
  const { t } = useI18n();

  return (
    <li class={cn("flex flex-col", props.entry.role === "user" ? "items-end" : "items-start")}>
      <div
        class={cn(
          "max-w-[85%] rounded-xl border px-4 py-3",
          props.entry.role === "user"
            ? "border-primary/30 bg-primary text-primary-foreground"
            : "bg-muted text-foreground",
        )}
      >
        <Badge variant="ghost" class="mb-2 px-0 text-[0.65rem] tracking-wider uppercase opacity-70">
          {t(props.entry.role === "user" ? "chat.role.user" : "chat.role.assistant")}
        </Badge>
        <p class="whitespace-pre-wrap text-sm">{props.entry.content || "…"}</p>
      </div>
    </li>
  );
};

/** The scrollable transcript, with the empty-state note above it. */
const ChatTranscript = (props: { entries: ChatEntry[] }) => {
  const { t } = useI18n();

  return (
    <>
      <Show when={props.entries.length === 0}>
        <p class="text-sm text-muted-foreground">{t("chat.empty")}</p>
      </Show>

      <ScrollArea type="auto" class="min-h-0 flex-1">
        <ol class="flex flex-col gap-3 pe-3">
          <For each={props.entries}>{(entry) => <ChatEntryRow entry={entry} />}</For>
        </ol>
      </ScrollArea>
    </>
  );
};

/** The failure from the last answer, if it did not finish cleanly. */
const ChatErrorAlert = (props: { message: string | null }) => {
  const { t } = useI18n();

  return (
    <Alert variant="destructive">
      <AlertTitle>{t("chat.error.title")}</AlertTitle>
      <AlertDescription>{props.message ?? t("chat.error.fallback")}</AlertDescription>
    </Alert>
  );
};

/** Draft input and send button; the parent submits the trimmed text. */
const ChatComposer = (props: { streaming: boolean; onSend: (text: string) => void }) => {
  const { t } = useI18n();
  const [draft, setDraft] = createSignal("");

  const send = (event: SubmitEvent) => {
    event.preventDefault();

    const content = draft().trim();
    if (content.length === 0 || props.streaming) {
      return;
    }

    setDraft("");
    props.onSend(content);
  };

  return (
    <form class="flex w-full items-end gap-2" onSubmit={send}>
      <Label for="chat-draft" class="sr-only">
        {t("chat.input.label")}
      </Label>
      <Input
        id="chat-draft"
        class="flex-1"
        value={draft()}
        onValueChange={setDraft}
        placeholder={t("chat.input.placeholder")}
        autocomplete="off"
      />
      <Button type="submit" disabled={props.streaming}>
        <Show when={props.streaming}>
          <Spinner data-icon="inline-start" />
        </Show>
        {props.streaming ? t("chat.sending") : t("chat.send")}
      </Button>
    </form>
  );
};

export const ChatView = () => {
  const { t } = useI18n();
  const honoClient = useHonoClientContext();
  const [ask, setAsk] = createSignal<Ask | null>(null);
  const chatRoutes = useChatRouteSelection();

  let nextEntryId = 0;
  let nextAskId = 0;

  const readEvents = async function* (state: ChatState, request: ChatRequest, signal: AbortSignal) {
    for await (const event of streamChatEvents(honoClient, request, signal)) {
      if (event.type === "delta") {
        const reply = state.entries.at(-1);
        if (reply) {
          reply.content += event.text;
        }
        // Commit one chunk so the reactive view can render it.
        yield;
      } else if (event.type === "error") {
        state.error = { message: event.message };
      }
    }
  };

  /**
   * The conversation is one async projection: `ask()` is the only input, and
   * each yield commits the transcript written so far. A new question re-runs
   * the generator, which supersedes an answer that is still streaming.
   */
  const chat = createProjection<ChatState>(
    async function* (state) {
      // Every reactive input is read before the first await (and first yield).
      const submission = ask();
      if (!submission) {
        return;
      }

      state.error = null;
      state.streaming = true;
      nextEntryId += 1;
      state.entries.push({ id: nextEntryId, role: "user", content: submission.text });
      nextEntryId += 1;
      state.entries.push({ id: nextEntryId, role: "assistant", content: "" });

      // Registered before the stream starts: a re-run or unmount aborts the
      // request instead of letting the generator finish for a reader that is gone.
      const controller = new AbortController();
      onCleanup(() => controller.abort());

      // Show the question and an empty reply before the first chunk.
      yield;

      try {
        for await (const _ of readEvents(
          state,
          chatRequestFor(state.entries, submission.routes),
          controller.signal,
        )) {
          yield;
        }
      } catch (error) {
        // An abort we asked for is not a failure the user should see.
        if (!controller.signal.aborted) {
          state.error = { message: error instanceof Error ? error.message : null };
        }
      }

      if (state.error) {
        // Do not leave a permanently empty "…" bubble behind a failed answer.
        const reply = state.entries.at(-1);
        if (reply?.role === "assistant" && reply.content.length === 0) {
          state.entries.pop();
        }
      }

      state.streaming = false;
    },
    { entries: [], streaming: false, error: null },
    { key: "id", seedLoadingValue: true },
  );

  const submitQuestion = (text: string) => {
    nextAskId += 1;
    setAsk({
      id: nextAskId,
      text,
      routes: chatRoutes.selected().map((route) => toChatRoute(route)),
    });
  };

  return (
    <Card class="flex h-full min-h-0 w-full flex-col">
      <CardHeader>
        <CardTitle>{t("chat.title")}</CardTitle>
        <CardDescription>{t("chat.description")}</CardDescription>
      </CardHeader>

      <CardContent class="flex min-h-0 flex-1 flex-col gap-4">
        <ChatRouteContextPicker
          selected={chatRoutes.selected()}
          onChange={chatRoutes.setSelected}
        />

        <ChatTranscript entries={chat.entries} />

        <Show when={chat.error}>{(error) => <ChatErrorAlert message={error().message} />}</Show>
      </CardContent>

      <CardFooter>
        <ChatComposer streaming={chat.streaming} onSend={submitQuestion} />
      </CardFooter>
    </Card>
  );
};
