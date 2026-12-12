import { expect, test } from "./fixtures";

const positiveInteger = /^[1-9]\d*$/u;

test("renders the map pane beside the chat", async ({ page }) => {
  await page.goto("/");

  const map = page.getByRole("region", { name: "Trail map" });
  await expect(map).toBeVisible();

  // The map bundle is imported lazily, so the canvas appears after the chat.
  await expect(page.locator(".maplibregl-canvas")).toBeVisible({ timeout: 15_000 });

  // Tiles are fetched after the map settles; the fixture supplies marked routes.
  await expect(page.locator("[data-route-count]")).toHaveAttribute(
    "data-route-count",
    positiveInteger,
    { timeout: 15_000 },
  );

  const chatTitle = page.getByText("Trail assistant");
  const [chatBox, mapBox] = await Promise.all([chatTitle.boundingBox(), map.boundingBox()]);

  expect(chatBox).not.toBeNull();
  expect(mapBox).not.toBeNull();
  expect(mapBox!.x).toBeGreaterThan(chatBox!.x);
  expect(mapBox!.width).toBeGreaterThan(0);
  expect(mapBox!.height).toBeGreaterThan(0);
});
