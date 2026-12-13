import type { Page } from "@playwright/test";

import { expect, test } from "./fixtures";

/** The page itself must never scroll; the active tab panel owns its overflow. */
const expectNoWindowScroll = async (page: Page) => {
  const metrics = await page.evaluate(() => ({
    scrollHeight: document.documentElement.scrollHeight,
    clientHeight: document.documentElement.clientHeight,
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));

  expect(metrics.scrollHeight).toBeLessThanOrEqual(metrics.clientHeight);
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth);
};

test.describe("desktop workspace", () => {
  test.use({ viewport: { width: 1024, height: 600 } });

  test("scrolls an overflowing tab panel instead of the window", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("tab", { name: "Routes" }).click();

    const panel = page.getByRole("tabpanel", { name: "Routes" });
    await expect(panel.getByText("Alta Via 1")).toBeVisible();

    expect(await panel.evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(
      true,
    );

    await panel.evaluate((element) => element.scrollTo(0, element.scrollHeight));

    // The header, subtitle, and tab strip stay put while only the panel scrolls.
    await expect(page.getByRole("heading", { name: "Trails Chat" })).toBeInViewport();
    await expect(page.getByRole("tab", { name: "Routes" })).toBeInViewport();
    await expectNoWindowScroll(page);
  });
});

test.describe("narrow workspace", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("keeps the header, tabs, and map inside the viewport", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("tab", { name: "Routes" }).click();

    await expect(
      page.getByRole("tabpanel", { name: "Routes" }).getByText("Alta Via 1"),
    ).toBeVisible();
    await expect(page.getByRole("heading", { name: "Trails Chat" })).toBeInViewport();
    await expect(page.getByRole("tab", { name: "Routes" })).toBeInViewport();
    await expect(page.getByRole("region", { name: "Trail map" })).toBeInViewport();

    await expectNoWindowScroll(page);
  });
});
