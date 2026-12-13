# Testing

`vp test` runs Vitest from the workspace root with two projects. The `node`
project covers Worker, data, and contract tests and uses the shared setup file in
`apps/web/src/test/setup.ts`; the `browser` project renders components in
Chromium for accessibility checks (see below). The Node setup starts MSW's
Node.js server with the handlers from
`apps/web/src/features/chat/worker/chat.mocks.ts` and
`apps/web/src/features/map/client/data/trails.mocks.ts`, fails on unhandled requests,
and resets story-specific overrides after every test:

```ts
import { afterAll, afterEach, beforeAll } from "vite-plus/test";
import { server } from "./server";

beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
```

A test overrides behavior with `server.use(...)` and asserts against the real
client. `chat-client.test.ts` covers both the streamed reply and the Worker
error path. Keep new mock handlers beside their router, as
`apps/web/src/features/chat/worker/chat.mocks.ts` does, rather
than stubbing `fetch` in individual tests or stories.

Worker routes that read D1 use `createTestDatabase` from
`apps/web/src/test/d1.ts`. It starts Miniflare's in-memory D1, applies every
checked-in migration from `apps/web/drizzle/`, and returns the real
`D1Database` binding, so tests exercise the schema and Drizzle queries together.
`route-plans.test.ts` is the reference: seed with `database.batch(...)`, pass
the binding through `createTestEnv`, and call the route with `app.request`.

## Component accessibility tests

`packages/ui` components and `apps/web` views have collocated
`<name>.a11y.test.tsx` files that run axe-core against the WCAG 2.0–2.2 A/AA
rules. They use `expectNoA11yViolations` from `@ui/test/a11y`, which mounts the
component in Chromium, waits for it to settle, and fails with the rule,
criterion, level, target, markup, and suggested fixes. Run them with the rest of
the suite (`pnpm test`) or individually:

```bash
pnpm test packages/ui/src/components/ui/button/button.a11y.test.tsx
```

Each package owns its test configuration in its own `vite.config.ts`:
`apps/web` configures Solid, Tailwind, and its `~/*`/`@ui/*` aliases for the app
and Worker tests, while `packages/ui` configures the design system with the
`@ui/*` alias and its own stylesheet. The root `vite.config.ts` only lists those
packages in `test.projects`, so `pnpm test` runs the whole workspace, but no
package test depends on root plugins or root aliases.

Within a package, the file extension picks the runtime: `*.test.ts` runs in Node
for Worker, data, and contract tests, while `*.test.tsx` renders components in
browser mode. The `.tsx` extension is what selects the browser project; the
`.a11y` part of `<name>.a11y.test.tsx` only marks a test that scans with axe.
Each browser project loads its package's real stylesheet and the dark theme from
a `browser-setup.ts` file, so axe checks real layout and color contrast.
Playwright is already used by the end-to-end suite; run
`pnpm exec playwright install chromium` once if the browser is missing. See
`packages/ui/README.md` for the harness and its `ready` hook.

## End-to-end tests

`pnpm test:e2e` runs Playwright in Chromium. The config starts the web dev
server (`pnpm dev` in `apps/web`) unless one is already listening; the gateway
Worker runs, but the Python service does not need to be up because every
`/api/chat` request is mocked.

The fixtures in `apps/web/e2e/fixtures.ts` reuse the same MSW handlers. Instead
of starting MSW's service worker in the app, an automatic fixture intercepts
the browser context and resolves each request with MSW's `getResponse`, then
continues unmatched requests to the dev server. Specs import `test` from the
fixtures and otherwise write normal Playwright tests:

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

Agent-facing rules for this suite live in
[`apps/web/e2e/AGENTS.md`](../apps/web/e2e/AGENTS.md).

### Web Vitals budgets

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

Install the browser once per machine (and on CI) before the first run:

```bash
pnpm exec playwright install --with-deps chromium
```

## Bundle size regression

`pnpm size` builds the app and checks the client and Worker bundles against
[Size Limit](https://github.com/ai/size-limit) budgets in
`apps/web/.size-limit.mjs`, then compares every measured bundle with the
checked-in snapshot in `apps/web/bundle-size.baseline.json`. Sizes are brotli,
because that is what Cloudflare serves:

| Bundle                         | What it covers                                |
| ------------------------------ | --------------------------------------------- |
| `client: initial JS`           | the Solid entry chunk                         |
| `client: initial CSS`          | Tailwind output referenced by the document    |
| `client: initial load`         | entry JavaScript plus CSS                     |
| `client: lazy maplibre`        | the map chunk loaded when the map pane mounts |
| `client: lazy maplibre worker` | MapLibre's web worker                         |
| `client: all assets`           | every file in `dist/client/assets`, fonts too |
| `worker: bundle`               | the deployable gateway Worker                 |

The absolute `limit` is a hard ceiling with a little headroom, while the
baseline is a snapshot: any growth fails the check, so a size increase becomes a
reviewable diff instead of silent drift. After confirming that the change is
intended, record it with:

```bash
pnpm size:update
```

Review the updated `apps/web/bundle-size.baseline.json` and include it in the
same change. `pnpm verify` runs `pnpm size` last. To re-measure an existing
build, use `node scripts/bundle-size.mjs --no-build`; add `--tolerance 2` to
allow up to 2% growth, or `--json` for a machine-readable report. Keep the entry
names in `.size-limit.mjs` stable: they are the baseline keys.

### Why is a bundle big?

When `pnpm size` reports growth, `pnpm size:why` runs an analysis build with
hidden source maps and attributes every minified byte in each JS chunk to a
package and module:

```
client · assets/virtual_solid-ssr-entry-client-*.js
  chunk: 201.65 kB minified · 63.27 kB brotli · 197.15 kB attributed to modules

  packages
     32.7%    64.38 kB  @solidjs/signals
     15.1%    29.70 kB  @ui-sdk/core
       15%    29.50 kB  tailwind-merge
     13.2%    25.96 kB  project
```

The command is analysis-only: it removes the maps and statistics it generates
afterwards, and the next `pnpm size` rebuilds the production output. Raw stats
stay in `apps/web/.size-report/*.json`; drop one into the
[Rollup Visualizer viewer](https://btd.github.io/rollup-plugin-visualizer/) for
a treemap. `--top <n>` limits the rows and `--json` prints the report for a
script. The attribution covers JavaScript; CSS, fonts, and other assets are
covered by the budgets in `pnpm size`.
