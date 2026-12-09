import type { ChatEvent } from "@app/contracts";
import { onSettled } from "solid-js";
import { createJSXDecorator, type Meta, type StoryObj } from "storybook-solidjs-vite";

import { I18nContextProvider } from "../integrations/i18n";
import { ChatView } from "./chat-view";

const encoder = new TextEncoder();

/** One response the gateway could send: a streamed answer as SSE frames. */
const streamEvents = (events: ChatEvent[]): Response => {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const event of events) {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
      }
      controller.close();
    },
  });

  return new Response(body, {
    status: 200,
    headers: { "content-type": "text/event-stream" },
  });
};

/**
 * `ChatView` talks to `/api/chat` through the Hono client, so the story swaps
 * `fetch` for the duration of the mount instead of booting the Worker.
 */
const stubGateway = (respond: () => Response) =>
  createJSXDecorator((Story) => {
    const StubGateway = () => {
      onSettled(() => {
        const original = globalThis.fetch;

        globalThis.fetch = async () => respond();

        return () => {
          globalThis.fetch = original;
        };
      });

      return <Story />;
    };

    return <StubGateway />;
  });

const meta = {
  title: "Web/Chat View",
  component: ChatView,
  decorators: [
    stubGateway(() =>
      streamEvents([
        { type: "delta", text: "The Alta Via 1 is best from late June to September. " },
        { type: "delta", text: "Book rifugi early; the popular ones fill months ahead." },
        { type: "done" },
      ]),
    ),
  ],
  render: () => (
    <I18nContextProvider>
      <main class="mx-auto w-full max-w-2xl py-4">
        <ChatView />
      </main>
    </I18nContextProvider>
  ),
} satisfies Meta<typeof ChatView>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Type a question and submit it to see the streamed reply. */
export const Default: Story = {};

export const GatewayError: Story = {
  decorators: [stubGateway(() => new Response("upstream error", { status: 502 }))],
};
