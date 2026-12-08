import type { ChatMessage } from "@app/contracts";
import { For, Show, createSignal } from "solid-js";
import { streamChat } from "./chat-client";

export const ChatView = () => {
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
      await streamChat({ messages: history }, (chatEvent) => {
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
      setError(cause instanceof Error ? cause.message : "Chat request failed.");
    } finally {
      setPending(false);
    }
  };

  return (
    <section class="chat">
      <ol class="chat__messages">
        <For each={messages()}>
          {(message) => (
            <li class={`bubble bubble--${message.role}`}>
              <span class="bubble__role">{message.role}</span>
              <p>{message.content || "…"}</p>
            </li>
          )}
        </For>
      </ol>

      <Show when={error()}>{(message) => <p class="chat__error">{message()}</p>}</Show>

      <form class="chat__composer" onSubmit={send}>
        <input
          value={draft()}
          onInput={(event) => setDraft(event.currentTarget.value)}
          placeholder="Ask about a trail…"
          autocomplete="off"
        />
        <button type="submit" disabled={pending()}>
          {pending() ? "Sending…" : "Send"}
        </button>
      </form>
    </section>
  );
};
