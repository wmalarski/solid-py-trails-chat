import type { FullConfig } from "@playwright/test";
import { chromium } from "@playwright/test";

/**
 * Loads the app once before the suite so Vite compiles the client module graph
 * outside the first measured test. Without it, the first test pays for the
 * on-demand transform and its paint metrics include dev-server compile time.
 */
export default async function globalSetup(config: FullConfig) {
  const baseURL = config.projects[0]?.use.baseURL;

  if (!baseURL) {
    throw new Error("Set `use.baseURL` in playwright.config.ts.");
  }

  const browser = await chromium.launch();
  const page = await browser.newPage();

  // This run only warms Vite's module graph. Keep the map's trail request off
  // the network so a slow or unavailable Overpass instance cannot stall it.
  await page.route("**/api/trails**", (route) =>
    route.fulfill({
      status: 200,
      headers: { "content-type": "application/geo+json" },
      body: JSON.stringify({ type: "FeatureCollection", features: [] }),
    }),
  );

  try {
    await page.goto(baseURL, { waitUntil: "networkidle" });
  } finally {
    await browser.close();
  }
}
