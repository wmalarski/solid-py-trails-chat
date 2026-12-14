import type { Page } from "@playwright/test";

import { expect, test } from "./fixtures";

const ALTA_VIA = "Alta Via 1";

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

  test("scrolls an overflowing routes panel in a scroll area instead of the window", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByRole("tab", { name: "Routes" }).click();

    const panel = page.getByRole("tabpanel", { name: "Routes" });
    await expect(panel.getByText(ALTA_VIA)).toBeVisible();
    expect(await panel.evaluate((element) => element.scrollHeight <= element.clientHeight)).toBe(
      true,
    );

    // The library scroll area comes before the per-route point lists in the DOM
    // and stays inside the card that owns the panel.
    const card = panel.locator('[data-slot="card"]');
    const viewport = panel.locator('[data-slot="scroll-area-viewport"]').first();
    const cardBox = await card.boundingBox();
    const viewportBox = await viewport.boundingBox();
    expect(cardBox).not.toBeNull();
    expect(viewportBox).not.toBeNull();
    expect(viewportBox!.x).toBeGreaterThanOrEqual(cardBox!.x);
    expect(viewportBox!.x + viewportBox!.width).toBeLessThanOrEqual(cardBox!.x + cardBox!.width);

    expect(
      await viewport.evaluate((element) => ({
        overflowY: getComputedStyle(element).overflowY,
        scrollable: element.scrollHeight > element.clientHeight,
      })),
    ).toStrictEqual({ overflowY: "auto", scrollable: true });

    await viewport.evaluate((element) => element.scrollTo(0, element.scrollHeight));

    // The header, subtitle, and tab strip stay put while only the routes list scrolls.
    await expect(page.getByRole("heading", { name: "Trail Planner" })).toBeInViewport();
    await expect(page.getByRole("tab", { name: "Routes" })).toBeInViewport();
    await expectNoWindowScroll(page);
  });

  test("scrolls only the route list on the planner tab", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 800 });
    await page.goto("/");
    await page.getByRole("tab", { name: "Routes" }).click();
    await page.getByRole("button", { name: `Edit ${ALTA_VIA}` }).click();

    const planner = page.getByRole("tabpanel", { name: "Planner" });
    await expect(planner.getByText(ALTA_VIA)).toBeVisible();
    await expect(planner.getByRole("list", { name: "Route points" })).toBeVisible();

    expect(await planner.evaluate((element) => element.scrollHeight <= element.clientHeight)).toBe(
      true,
    );

    const viewport = planner.locator('[data-slot="scroll-area-viewport"]');
    expect(
      await viewport.evaluate((element) => ({
        overflowY: getComputedStyle(element).overflowY,
        scrollable: element.scrollHeight > element.clientHeight,
      })),
    ).toStrictEqual({ overflowY: "auto", scrollable: true });
    await expect(page.getByRole("button", { name: "Save as new" })).toBeInViewport();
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
    await expect(page.getByRole("heading", { name: "Trail Planner" })).toBeInViewport();
    await expect(page.getByRole("tab", { name: "Routes" })).toBeInViewport();
    await expect(page.getByRole("region", { name: "Trail map" })).toBeInViewport();

    await expectNoWindowScroll(page);
  });
});
