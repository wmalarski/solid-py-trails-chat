import type { Meta, StoryObj } from "storybook-solidjs-vite";

import { chatErrorHandler, chatHandler } from "~/features/chat/worker/chat.mocks";

import { ChatView } from "./chat-view";

/**
 * `ChatView` talks to `/api/chat` through the Hono client. MSW intercepts that
 * request in the browser, so stories exercise the real client without booting
 * the gateway Worker.
 *
 * `useI18n()` is satisfied by the `withI18n` preview decorator.
 */
const meta = {
  title: "Web/Chat View",
  component: ChatView,
  parameters: {
    msw: { handlers: [chatHandler()] },
  },
  render: () => (
    <main class="mx-auto w-full max-w-2xl py-4">
      <ChatView />
    </main>
  ),
} satisfies Meta<typeof ChatView>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Type a question and submit it to see the streamed reply. */
export const Default: Story = {};

export const GatewayError: Story = {
  parameters: {
    msw: { handlers: [chatErrorHandler()] },
  },
};
