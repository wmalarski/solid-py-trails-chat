import { chromium, type FullConfig } from "@playwright/test";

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

  try {
    await page.goto(baseURL, { waitUntil: "networkidle" });
  } finally {
    await browser.close();
  }
}
