---
name: E2E and Performance Tests
description: Write or debug Playwright end-to-end specs and Web Vitals budgets in apps/web/e2e. Use when adding a browser test, changing fixtures or MSW handlers, or fixing a performance-budget failure.
---

# E2E and performance tests

Read `apps/web/e2e/AGENTS.md` for the current fixture and budget rules.

## Run

```bash
pnpm test:e2e
pnpm exec playwright install --with-deps chromium   # once per machine / CI
```

The config starts the web dev server unless one is already listening. The Python
service does not need to be up; `/api/chat` is mocked.

## Write a spec

Import `test` from `./fixtures` and write a normal Playwright test:

```ts
import { expect, test } from "./fixtures";

test("renders the mocked reply", async ({ page }) => {
  await page.goto("/");
  // ...
});
```

- Playwright fulfills each route with a complete body, so assert on the final
  transcript, not on intermediate streaming states.
- Replace the whole handler list with the `handlers` fixture option, or use the
  `msw` fixture for one test.

```ts
test.use({ handlers: [chatErrorHandler()] });

test("posts the conversation", async ({ msw, page }) => {
  msw.use(http.post(CHAT_ENDPOINT, () => chatEventStream(defaultChatEvents)));
});
```

## Web Vitals budgets

Default budgets: TTFB 800 ms, FCP 1800 ms, LCP 2500 ms, CLS 0.1, INP 200 ms.
Every test is measured; unobserved metrics are skipped. Override per describe
block or test:

```ts
test.use({ performanceBudget: { lcp: 2_000 } });
```

Budgets guard a development build on localhost, not field performance.

## Debug

- A budget failure names the metric and value; check the `web-vitals`
  annotation and `web-vitals.json` in the report.
- Keep new MSW handlers beside the router, not in the spec.
- If a test needs the real Worker, remember the e2e fixtures intercept before the
  dev server; continue unmatched requests explicitly.
