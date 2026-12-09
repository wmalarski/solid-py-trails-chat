import { defineConfig, devices } from "@playwright/test";
import process from "node:process";

const port = 5173;
const baseURL = `http://127.0.0.1:${port}`;

/**
 * Browser tests run against the Vite dev server. MSW intercepts `/api/chat`
 * inside the browser (see `e2e/fixtures.ts`), so the gateway and the Python
 * service do not need to be running.
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? "github" : "list",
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
