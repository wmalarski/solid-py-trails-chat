import { expect, test } from "./fixtures";

const ALTA_VIA = "Alta Via 1";

test("saves a new route into the library", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("tab", { name: "Planner" }).click();

  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByLabel("Route name").fill("Giewont loop");
  await page.getByRole("button", { name: "Save route" }).click();

  await expect(page.getByText("Saved", { exact: true })).toBeVisible();

  await page.getByRole("tab", { name: "Routes" }).click();

  await expect(page.getByText("Giewont loop")).toBeVisible();
  await expect(page.getByText("0 points")).toBeVisible();
});

test("opens a saved route in the planner and removes it from the library", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("tab", { name: "Routes" }).click();

  await expect(page.getByText(ALTA_VIA)).toBeVisible();

  await page.getByRole("button", { name: "Edit Alta Via 1" }).click();
  await expect(page.getByRole("tab", { name: "Planner" })).toHaveAttribute("data-selected", "");
  await expect(page.getByLabel("Route name")).toHaveValue(ALTA_VIA);

  await page.getByRole("tab", { name: "Routes" }).click();
  await page.getByRole("button", { name: "Delete route Alta Via 1" }).click();
  await page.getByRole("button", { name: "Confirm delete" }).click();

  await expect(page.getByText(ALTA_VIA)).toHaveCount(0);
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
