import type { Page } from "@playwright/test";

import { expect, test } from "./fixtures";

const ALTA_VIA = "Alta Via 1";
const USE_IN_CHAT = `Use in chat: ${ALTA_VIA}`;

/**
 * Opens the planner on an empty stretch of ocean and adds one custom point
 * through the map's click-to-add popup. Routes without points cannot be saved,
 * so the save flow needs at least one point.
 */
const addMapPoint = async (page: Page) => {
  await page.goto("/?lat=0&lng=0&zoom=4");
  await page.getByRole("tab", { name: "Planner" }).click();

  const canvas = page.locator(".maplibregl-canvas");
  await expect(canvas).toBeVisible({ timeout: 15_000 });

  // The legend only mounts once MapLibre has loaded and bound its interactions.
  await expect(page.getByText("Route marking")).toBeVisible({ timeout: 15_000 });

  const box = await canvas.boundingBox();
  await canvas.click({ position: { x: box!.width / 2, y: box!.height / 2 } });
  await page.getByRole("button", { name: "Add to route" }).click();

  await expect(page.getByText("Route points: 1")).toBeVisible();
};

test("saves a new route into the library", async ({ page }) => {
  await addMapPoint(page);

  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByLabel("Route name").fill("Giewont loop");
  await page.getByRole("button", { name: "Save route" }).click();

  await expect(page.getByText("Saved", { exact: true })).toBeVisible();

  await page.getByRole("tab", { name: "Routes" }).click();

  const savedRoute = page
    .getByRole("tabpanel", { name: "Routes" })
    .getByRole("listitem")
    .filter({ hasText: "Giewont loop" });

  await expect(savedRoute).toBeVisible();
  await expect(savedRoute.getByText("Point on map")).toBeVisible();
});

test("opens a saved route in the planner and removes it from the library", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("tab", { name: "Routes" }).click();

  await expect(page.getByText(ALTA_VIA)).toBeVisible();

  await page.getByRole("button", { name: "Edit Alta Via 1" }).click();
  await expect(page.getByRole("tab", { name: "Planner" })).toHaveAttribute("data-selected", "");
  await expect(page.getByRole("tabpanel", { name: "Planner" }).getByText(ALTA_VIA)).toBeVisible();

  await page.getByRole("tab", { name: "Routes" }).click();
  await page.getByRole("button", { name: "Delete route Alta Via 1" }).click();
  await page.getByRole("button", { name: "Confirm delete" }).click();

  await expect(page.getByText(ALTA_VIA)).toHaveCount(0);
});

test("adds a saved route to the chat context", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("tab", { name: "Routes" }).click();

  await expect(page.getByText(ALTA_VIA)).toBeVisible();
  await expect(page.getByRole("button", { name: USE_IN_CHAT })).toBeVisible();

  await page.getByRole("button", { name: USE_IN_CHAT }).click();

  await expect(page.getByRole("tab", { name: "Chat" })).toHaveAttribute("data-selected", "");
  await expect(page.getByRole("button", { name: "Remove Alta Via 1" })).toBeVisible();

  await page.getByRole("tab", { name: "Routes" }).click();
  await expect(page.getByRole("button", { name: USE_IN_CHAT })).toHaveCount(0);
});

test("toggles route visibility, done state, and a whole folder", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("tab", { name: "Routes" }).click();

  await page.getByRole("button", { name: "Hide Alta Via 1" }).click();
  await expect(page.getByRole("button", { name: "Show Alta Via 1" })).toBeVisible();

  await page.getByRole("button", { name: "Mark done Alta Via 1" }).click();
  await expect(page.getByRole("button", { name: "Mark not done Alta Via 1" })).toBeVisible();

  await page.getByRole("button", { name: "Show all" }).first().click();
  await expect(page.getByRole("button", { name: "Hide all" }).first()).toBeVisible();
});
