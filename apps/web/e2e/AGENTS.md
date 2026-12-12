# End-to-end tests (apps/web/e2e)

`pnpm test:e2e` runs Playwright in Chromium. The config starts the web dev
server (`pnpm dev` in `apps/web`) unless one is already listening; the gateway
Worker runs, but the Python service does not need to be up because every
`/api/chat` request is mocked.

Install the browser once per machine (and on CI) before the first run:

```bash
pnpm exec playwright install --with-deps chromium
```

## Fixtures

The fixtures in `apps/web/e2e/fixtures.ts` reuse the same MSW handlers as the
unit tests. Instead of starting MSW's service worker in the app, an automatic
fixture intercepts the browser context and resolves each request with MSW's
`getResponse`, then continues unmatched requests to the dev server. Specs import
`test` from the fixtures and otherwise write normal Playwright tests:

```ts
import { expect, test } from "./fixtures";

test("renders the mocked reply", async ({ page }) => {
  await page.goto("/");
  // ...
});
```

Playwright fulfills each route with a complete body, so a streamed MSW response
reaches the page in one piece. Assert on the final transcript, not on
intermediate streaming states.

`handlers` is a fixture option, so a spec can replace the whole list:

```ts
test.describe("when the gateway fails", () => {
  test.use({ handlers: [chatErrorHandler()] });
});
```

For behavior scoped to one test, use the `msw` fixture like `server.use(...)`:

```ts
test("posts the conversation", async ({ msw, page }) => {
  msw.use(http.post(CHAT_ENDPOINT, () => chatEventStream(defaultChatEvents)));
});
```

## Web Vitals budgets

Every test is measured. An automatic fixture installs a buffered
`PerformanceObserver` before the app boots and records:

| Metric | Default budget |
| ------ | -------------- |
| TTFB   | 800 ms         |
| FCP    | 1800 ms        |
| LCP    | 2500 ms        |
| CLS    | 0.1            |
| INP    | 200 ms         |

When the test body finishes, the fixture reads the metrics and fails the test if
any measured value is over budget. The values are also attached to the report
as `web-vitals.json` and listed in a `web-vitals` annotation. `globalSetup`
loads the page once first, so Vite's on-demand compilation is not charged to the
first test.

The default budget applies to every test. Override one or more metrics for a
describe block or a single test; unlisted metrics keep the default:

```ts
test.use({
  performanceBudget: { lcp: 2_000 },
});
```

A metric that was not observed, such as INP in a test with no interaction, is
skipped. These budgets guard a development build on localhost; they are not a
substitute for field measurements.

The full authoring and debugging recipe is the `e2e-performance` skill.
