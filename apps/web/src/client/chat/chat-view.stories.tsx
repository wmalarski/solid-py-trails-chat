import { chatErrorHandler, chatHandler } from "../../worker/chat.mocks";
import type { Meta, StoryObj } from "storybook-solidjs-vite";

import { I18nContextProvider } from "../integrations/i18n";
import { ChatView } from "./chat-view";

/**
 * `ChatView` talks to `/api/chat` through the Hono client. MSW intercepts that
 * request in the browser, so stories exercise the real client without booting
 * the gateway Worker.
 */
const meta = {
  title: "Web/Chat View",
  component: ChatView,
  parameters: {
    msw: { handlers: [chatHandler()] },
  },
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
  parameters: {
    msw: { handlers: [chatErrorHandler()] },
  },
};
