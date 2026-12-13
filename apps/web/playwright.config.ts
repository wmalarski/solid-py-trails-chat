import process from "node:process";

import { defineConfig, devices } from "@playwright/test";

const port = 5173;
const baseURL = `http://127.0.0.1:${port}`;

/**
 * Browser tests run against the Vite dev server. MSW intercepts `/api/chat`
 * inside the browser (see `e2e/fixtures.ts`), so the gateway and the Python
 * service do not need to be running.
 */
export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.ts",
  fullyParallel: true,
  // Every test asserts Web Vitals budgets, and an unbounded worker count on a
  // many-core machine makes them measure CPU contention between Chromium
  // instances instead of the page. Four workers keep the suite fast without
  // starving the innermost paint and interaction timings.
  workers: 4,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI
    ? [["github"], ["html", { open: "never" }]]
    : [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `pnpm dev --port ${port} --strictPort`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
