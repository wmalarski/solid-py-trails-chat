import { Buffer } from "node:buffer";
import { readFileSync } from "node:fs";

import type { Page, Request as PlaywrightRequest } from "@playwright/test";
import { expect, test as base } from "@playwright/test";
import type { RequestHandler } from "msw";
import { getResponse, http, HttpResponse } from "msw";

import { chatHandlers } from "~/features/chat/worker/chat.mocks";
import { createRoutePlannerHandlers } from "~/features/route-planner/worker/route-planner.mocks";

import type { PerformanceBudget, WebVitalName, WebVitals } from "./performance";
import { defaultPerformanceBudget, installWebVitals } from "./performance";

/** The same checked-in extract Storybook serves for its map stories. */
const trailsFixture = readFileSync(
  new URL("../src/features/map/client/data/trails-demo.geojson", import.meta.url),
  "utf8",
);

const trailHandler = http.get(
  "*/api/trails",
  () =>
    new HttpResponse(trailsFixture, {
      headers: { "content-type": "application/geo+json" },
    }),
);

/** Headers that describe the connection or body framing and cannot be replayed as-is. */
const CONNECTION_HEADERS = [
  "connection",
  "content-encoding",
  "content-length",
  "host",
  "keep-alive",
  "transfer-encoding",
];

type MswFixture = {
  /**
   * Adds handlers for the rest of the current test. The last call wins, just
   * like `server.use(...)` in Vitest and Storybook.
   */
  use: (...handlers: RequestHandler[]) => void;
};

type MswOptions = {
  /**
   * Handlers active for the whole test. Override them per describe block or
   * per test with `test.use({ handlers: [...] })`.
   */
  handlers: RequestHandler[];
};

type PerformanceOptions = {
  /**
   * Maximum value for each Web Vital. Partial overrides merge over
   * `defaultPerformanceBudget`, so a test can tighten one metric.
   */
  performanceBudget: PerformanceBudget;
};

/**
 * The MSW handlers are the fixture: the same `chat.mocks.ts` routes back the
 * Vitest suite, the Storybook stories, and these browser tests.
 *
 * Playwright owns the request interception instead of MSW's service worker, so
 * the app needs no test-only bootstrap. Each intercepted request is resolved
 * with MSW's `getResponse`, and unmatched requests continue to the dev server.
 *
 * Playwright fulfills a route with a complete body, so streamed responses are
 * delivered in one piece. Assert on the finished transcript rather than on
 * intermediate streaming states.
 */
export const test = base.extend<
  MswOptions & { msw: MswFixture } & PerformanceOptions & { webVitals: void }
>({
  handlers: [[...chatHandlers, trailHandler], { option: true }],

  // Automatic so a test that never touches `msw` still gets the default routes.
  msw: [
    async ({ context, handlers }, use) => {
      // Copy so `msw.use(...)` does not mutate the array a `test.use` caller owns.
      // Route-planner handlers start below the caller's list so a test override
      // wins, and get a fresh state for every test.
      const active = [...createRoutePlannerHandlers(), ...handlers];

      await context.route("**/*", async (route) => {
        const response = await getResponse(active, toRequest(route.request()));

        if (!response) {
          // A test that replaces the handler list should still keep the map
          // offline instead of reaching the gateway's trail proxy.
          if (new URL(route.request().url()).pathname === "/api/trails") {
            await route.fulfill({
              status: 200,
              headers: { "content-type": "application/geo+json" },
              body: JSON.stringify({ type: "FeatureCollection", features: [] }),
            });
            return;
          }

          await route.continue();
          return;
        }

        const headers = withoutConnectionHeaders(response.headers);
        const body = await response.arrayBuffer();

        await route.fulfill({
          status: response.status,
          headers,
          // 204 and 304 responses must not carry a body.
          body: body.byteLength === 0 ? undefined : Buffer.from(body),
        });
      });

      await use({
        use: (...next) => {
          active.unshift(...next);
        },
      });
    },
    { auto: true },
  ],

  performanceBudget: [{}, { option: true }],

  // Automatic so every test is measured and held to its budget.
  webVitals: [
    async ({ page, performanceBudget }, use) => {
      const budget = { ...defaultPerformanceBudget, ...performanceBudget };

      await page.addInitScript(installWebVitals);

      await use();

      await settleWebVitals(page);

      const vitals = await page.evaluate(() => window.__webVitals ?? {});
      const info = test.info();

      await info.attach("web-vitals.json", {
        body: JSON.stringify(vitals, null, 2),
        contentType: "application/json",
      });

      info.annotations.push({
        type: "web-vitals",
        description: formatVitals(vitals),
      });

      const overruns = findBudgetOverruns(vitals, budget);

      expect(
        overruns,
        `Web Vitals exceeded the budget for "${info.title}":\n${overruns.join("\n")}`,
      ).toStrictEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

/**
 * Lets pending font swaps and paint callbacks run before the metrics are read,
 * so LCP reflects the last rendered frame rather than an earlier one.
 */
const settleWebVitals = async (page: Page) => {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    });
  });
};

const findBudgetOverruns = (vitals: WebVitals, budget: PerformanceBudget) =>
  (Object.entries(budget) as [WebVitalName, number | undefined][]).flatMap(([name, limit]) => {
    const value = vitals[name];

    if (value === undefined || limit === undefined || value <= limit) {
      return [];
    }

    return [`- ${name}: ${formatValue(name, value)} (budget ${formatLimit(name, limit)})`];
  });

const formatVitals = (vitals: WebVitals) =>
  (Object.entries(vitals) as [WebVitalName, number][])
    .map(([name, value]) => `${name}=${formatValue(name, value)}`)
    .join(", ");

const formatValue = (name: WebVitalName, value: number) =>
  name === "cls" ? value.toFixed(3) : `${value.toFixed(0)}ms`;

const formatLimit = (name: WebVitalName, limit: number) =>
  name === "cls" ? limit.toFixed(3) : `${limit}ms`;

/** Rebuilds the browser request as a `Request` that MSW handlers can resolve. */
const toRequest = (request: PlaywrightRequest): Request => {
  const headers = new Headers(request.headers());
  for (const name of CONNECTION_HEADERS) {
    headers.delete(name);
  }

  const body = request.postDataBuffer();

  return new Request(request.url(), {
    method: request.method(),
    headers,
    // Copy into a plain `Uint8Array`: Node's `Buffer` type does not satisfy the
    // DOM `BodyInit` union under `skipLibCheck`.
    body: body && body.byteLength > 0 ? new Uint8Array(body) : undefined,
  });
};

const withoutConnectionHeaders = (headers: Headers) => {
  const result = Object.fromEntries(headers);

  for (const name of CONNECTION_HEADERS) {
    delete result[name];
  }

  return result;
};
