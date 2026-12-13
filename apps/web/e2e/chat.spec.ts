import { http } from "msw/http";

import {
  CHAT_ENDPOINT,
  chatErrorHandler,
  chatEventStream,
  defaultChatEvents,
} from "~/features/chat/worker/chat.mocks";
import type { ChatRequest } from "~/features/chat/worker/contract";

import { expect, test } from "./fixtures";

// Every test is held to the Web Vitals budget from `./performance.ts`; the
// automatic fixture in `./fixtures.ts` asserts it after each test body.

const replyText = defaultChatEvents
  .flatMap((event) => (event.type === "delta" ? [event.text] : []))
  .join("");

test("renders the chat shell", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByText("Trail assistant")).toBeVisible();
  await expect(page.getByText("No messages yet. Ask about a trail to get started.")).toBeVisible();
});

test("renders the mocked assistant reply", async ({ page }) => {
  await page.goto("/");

  await page.getByLabel("Message").fill("When should I hike the Alta Via 1?");
  await page.getByRole("button", { name: "Send" }).click();

  await expect(page.getByText("When should I hike the Alta Via 1?")).toBeVisible();
  await expect(page.getByText(replyText)).toBeVisible();
});

test("posts the conversation to the mocked endpoint", async ({ msw, page }) => {
  const submitted: ChatRequest[] = [];

  msw.use(
    http.post(CHAT_ENDPOINT, async ({ request }) => {
      submitted.push((await request.json()) as ChatRequest);
      return chatEventStream(defaultChatEvents);
    }),
  );

  await page.goto("/");
  await page.getByLabel("Message").fill("Which rifugi are open in May?");
  await page.getByRole("button", { name: "Send" }).click();

  await expect(page.getByText(replyText)).toBeVisible();

  expect(submitted).toStrictEqual([
    { messages: [{ role: "user", content: "Which rifugi are open in May?" }] },
  ]);
});

test("posts the selected route context beside the conversation", async ({ msw, page }) => {
  const submitted: ChatRequest[] = [];

  msw.use(
    http.post(CHAT_ENDPOINT, async ({ request }) => {
      submitted.push((await request.json()) as ChatRequest);
      return chatEventStream(defaultChatEvents);
    }),
  );

  await page.goto("/");

  await page.getByRole("combobox", { name: "Route context" }).click();
  await page.getByRole("option", { name: "Alta Via 1" }).click();
  await expect(page.getByRole("button", { name: "Remove Alta Via 1" })).toBeVisible();

  await page.getByLabel("Message").fill("When should I hike this route?");
  await page.getByRole("button", { name: "Send" }).click();

  await expect(page.getByText(replyText)).toBeVisible();

  expect(submitted).toHaveLength(1);
  expect(submitted[0]?.routes?.map((route) => route.name)).toStrictEqual(["Alta Via 1"]);
  expect(submitted[0]?.routes?.[0]?.points.map((point) => point.name)).toStrictEqual([
    "Giewont",
    "Kondracka Kopa",
    "Hala Kondratowa",
  ]);
});

test.describe("when the gateway fails", () => {
  test.use({ handlers: [chatErrorHandler()] });

  test("shows the error alert instead of an empty reply", async ({ page }) => {
    await page.goto("/");

    await page.getByLabel("Message").fill("Any trail nearby?");
    await page.getByRole("button", { name: "Send" }).click();

    const alert = page.getByRole("alert");
    await expect(alert).toContainText("Request failed");
    await expect(alert).toContainText("Chat request failed (502).");

    // The placeholder assistant bubble is removed, leaving only the question.
    const transcript = page.locator("ol");
    await expect(transcript.getByText("…")).toHaveCount(0);
  });
});
