import { expectNoA11yViolations } from "@ui/test/a11y";
import { describe, expect, it, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser/context";

import { HonoClientContextProvider } from "~/integrations/hono-client/hono-client-context";
import { I18nContextProvider } from "~/integrations/i18n";

import { ChatView } from "./chat-view";

const reply = "The Alta Via 1 is best from late June to September.";

vi.mock("./chat-client", () => ({
  async *streamChatEvents() {
    await Promise.resolve();
    yield { type: "delta", text: reply };
    yield { type: "done" };
  },
}));

const ChatShell = () => (
  <I18nContextProvider>
    <HonoClientContextProvider>
      <main class="mx-auto w-full max-w-2xl p-4">
        <ChatView />
      </main>
    </HonoClientContextProvider>
  </I18nContextProvider>
);

describe("ChatView", () => {
  it("has no WCAG violations in the empty state", async () => {
    const results = await expectNoA11yViolations(() => <ChatShell />, {
      ready: async () => {
        await expect
          .element(page.getByText("No messages yet. Ask about a trail to get started."))
          .toBeVisible();
        await expect.element(page.getByLabelText("Message")).toBeInTheDocument();
        await expect.element(page.getByRole("button", { name: "Send" })).toBeEnabled();
      },
    });

    expect(results.passes.map((rule) => rule.id)).toContain("label");
  });

  it("has no WCAG violations after a streamed reply", async () => {
    await expectNoA11yViolations(() => <ChatShell />, {
      ready: async () => {
        await page.getByLabelText("Message").fill("When should I hike the Alta Via 1?");
        await page.getByRole("button", { name: "Send" }).click();

        await expect.element(page.getByText(reply)).toBeVisible();
        await expect.element(page.getByRole("button", { name: "Send" })).toBeEnabled();
      },
    });
  });
});
