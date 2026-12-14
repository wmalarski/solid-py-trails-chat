import type { Page } from "@playwright/test";

import { expect, test } from "./fixtures";

const ALTA_VIA = "Alta Via 1";
const ROUTE_ACTIONS = `More actions for ${ALTA_VIA}`;
const SHOW_ON_MAP = `Show on map: ${ALTA_VIA}`;
const ZAKOPANE_LATITUDE = /lat=49\./u;
const ZAKOPANE_LONGITUDE = /lng=19\./u;
const EMPTY_MAP_URL = "/?lat=0&lng=0&zoom=4";
const LEGEND_HEADING = "Route marking";
const SELECTED_ATTRIBUTE = "data-selected";
const ADD_TO_ROUTE = "Add to route";
const ADD_TO_START = "Add to start";

/**
 * Opens the planner on an empty stretch of ocean and adds one custom point
 * through the map's click-to-add popup. Routes without points cannot be saved,
 * so the save flow needs at least one point.
 */
const addMapPoint = async (page: Page) => {
  await page.goto(EMPTY_MAP_URL);
  await page.getByRole("tab", { name: "Planner" }).click();

  const canvas = page.locator(".maplibregl-canvas");
  await expect(canvas).toBeVisible({ timeout: 15_000 });

  // The legend only mounts once MapLibre has loaded and bound its interactions.
  await expect(page.getByText(LEGEND_HEADING)).toBeVisible({ timeout: 15_000 });

  const box = await canvas.boundingBox();
  await canvas.click({ position: { x: box!.width / 2, y: box!.height / 2 } });
  await page.getByRole("button", { name: ADD_TO_ROUTE }).click();
  await expect(page.getByRole("button", { name: ADD_TO_ROUTE })).toHaveCount(0);

  await expect(page.getByText("Route points: 1")).toBeVisible();
};

test("shows map point actions only in the planner", async ({ page }) => {
  await page.goto(EMPTY_MAP_URL);
  await expect(page.getByRole("tab", { name: "Chat" })).toHaveAttribute(SELECTED_ATTRIBUTE, "");

  const canvas = page.locator(".maplibregl-canvas");
  await expect(canvas).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(LEGEND_HEADING)).toBeVisible({ timeout: 15_000 });

  const box = await canvas.boundingBox();
  await canvas.click({ position: { x: box!.width / 2, y: box!.height / 2 } });
  await expect(page.getByRole("button", { name: ADD_TO_ROUTE })).toHaveCount(0);
  await expect(page.getByRole("button", { name: ADD_TO_START })).toHaveCount(0);

  await page.getByRole("tab", { name: "Routes" }).click();
  await expect(page.getByRole("button", { name: ADD_TO_ROUTE })).toHaveCount(0);

  await page.getByRole("tab", { name: "Planner" }).click();
  await expect(page.getByRole("button", { name: ADD_TO_ROUTE })).toBeVisible();
  await expect(page.getByRole("button", { name: ADD_TO_START })).toBeVisible();

  await page.getByRole("button", { name: ADD_TO_START }).click();
  await expect(page.getByRole("button", { name: ADD_TO_ROUTE })).toHaveCount(0);
  await expect(page.getByText("Route points: 1")).toBeVisible();
});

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
  await expect(page.getByRole("tab", { name: "Planner" })).toHaveAttribute(SELECTED_ATTRIBUTE, "");
  await expect(page.getByRole("tabpanel", { name: "Planner" }).getByText(ALTA_VIA)).toBeVisible();

  await page.getByRole("tab", { name: "Routes" }).click();
  await page.getByRole("button", { name: ROUTE_ACTIONS }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();

  await expect(page.getByText(ALTA_VIA)).toHaveCount(0);
});

test("adds a saved route to the chat context", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("tab", { name: "Routes" }).click();

  await expect(page.getByText(ALTA_VIA)).toBeVisible();

  await page.getByRole("button", { name: ROUTE_ACTIONS }).click();
  await page.getByRole("menuitem", { name: "Use in chat" }).click();

  await expect(page.getByRole("tab", { name: "Chat" })).toHaveAttribute(SELECTED_ATTRIBUTE, "");
  await expect(page.getByRole("button", { name: "Remove Alta Via 1" })).toBeVisible();

  await page.getByRole("tab", { name: "Routes" }).click();
  await page.getByRole("button", { name: ROUTE_ACTIONS }).click();
  await expect(page.getByRole("menuitem", { name: "Use in chat" })).toHaveCount(0);
});

test("toggles route visibility, done state, and a whole folder", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("tab", { name: "Routes" }).click();

  await page.getByRole("button", { name: ROUTE_ACTIONS }).click();
  await page.getByRole("menuitem", { name: "Hide" }).click();

  await page.getByRole("button", { name: ROUTE_ACTIONS }).click();
  await expect(page.getByRole("menuitem", { name: "Show" })).toBeVisible();
  await page.getByRole("menuitem", { name: "Mark done" }).click();

  await page.getByRole("button", { name: ROUTE_ACTIONS }).click();
  await expect(page.getByRole("menuitem", { name: "Mark not done" })).toBeVisible();
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Show all" }).first().click();
  await expect(page.getByRole("button", { name: "Hide all" }).first()).toBeVisible();
});

/**
 * The map publishes its settled viewport to the URL, so the params prove the
 * fit landed on the route near Zakopane instead of the ocean view the page
 * opened with. A route's own points span 49.23–49.25 N and 19.89–19.94 E.
 */
test("moves the map to a saved route from the library", async ({ page }) => {
  await page.goto(EMPTY_MAP_URL);
  await page.getByRole("tab", { name: "Routes" }).click();

  // The legend mounts only after MapLibre's style loads, and a fit needs a map.
  await expect(page.getByText(LEGEND_HEADING)).toBeVisible({ timeout: 15_000 });

  await expect(page.getByText(ALTA_VIA)).toBeVisible();
  await page.getByRole("button", { name: SHOW_ON_MAP }).click();

  await expect(page).toHaveURL(ZAKOPANE_LATITUDE);
  await expect(page).toHaveURL(ZAKOPANE_LONGITUDE);
});
