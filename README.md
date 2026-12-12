# Trails Chat

Solid 2 single-page app on Cloudflare Workers, with a private Python chat
service reached through a service binding. The JavaScript toolchain runs on
[Vite+](https://viteplus.dev).

## Shape

```
.
├─ apps/web/                  # the only public origin
│  ├─ src/App.tsx             # Solid 2 root component (start mode)
│  ├─ src/Document.tsx        # HTML document shell (start mode)
│  ├─ src/features/           # feature slices, each split client/worker
│  │  ├─ chat/
│  │  │  ├─ client/           # view, typed Hono client calls, collocated stories
│  │  │  └─ worker/           # /api/chat router, handlers, MSW mocks
│  │  └─ map/
│  │     ├─ client/           # viewport loader + demo fixture for mocks
│  │     └─ worker/           # /api/trails router, handlers, Hono cache
│  ├─ src/integrations/       # shared integrations: Hono RPC, Overpass, i18n
│  ├─ src/worker/             # gateway entry, Access guard, middleware
│  ├─ e2e/                    # Playwright specs + MSW-backed fixtures
│  ├─ wrangler.jsonc          # assets, CHAT binding, Access vars
│  └─ vite.config.ts
├─ apps/storybook/            # Storybook runtime for @app/ui and the web app
│  └─ .storybook/             # main/preview config + preview stylesheet
├─ services/chat-python/      # private Python Worker (workers_dev: false)
│  ├─ src/entry.py            # WorkerEntrypoint.fetch
│  ├─ src/chat.py             # chat orchestration / model call
│  ├─ src/contracts.py        # Pydantic mirror of the wire contract
│  └─ wrangler.jsonc
├─ packages/contracts/        # gateway ⇄ Python chat contract + fixtures
├─ packages/ui/               # shared Solid UI component library (@app/ui)
│  └─ src/components/ui/      # one folder per component: source, story, a11y test
└─ scripts/
   ├─ dev.mjs                 # runs the Vite app and Python service together
   └─ deploy.mjs              # ordered deploy: Python first, entry Worker last
```

### Feature slices

`apps/web/src` is split into feature slices under `src/features`. Each slice
mirrors the two sides of the gateway in `client/` (Solid views, typed client
calls, collocated stories) and `worker/` (a small Hono router plus its
handlers). The root `src/worker/index.ts` only mounts those routers with
`app.route()`, and handlers use `createFactory`/`defineHandler` from Hono so
they keep the Worker `Env` type outside the router file. Each slice keeps its
client-facing contract next to the router (`worker/contract.ts`), while
`packages/contracts` only holds the wire schema shared with the Python service.
Cross-cutting code stays in `src/integrations` (Hono RPC client, i18n, Overpass
client), and cross-cutting Worker middleware lives beside the entry in
`src/worker/middleware.ts`, with reusable request guards such as JSON media-type,
origin, and body-size checks in `src/worker/request-guards.ts`; map-level trail
types live in the map slice.

### Why one entry Worker

The browser only ever talks to `apps/web`. That Worker serves the Solid assets,
owns authentication and rate limiting, and proxies `/api/chat` to the Python
service through the `CHAT` binding. The Python Worker has no route and no
`workers.dev` hostname, so it cannot be called directly.

The gateway ⇄ Python seam is plain HTTP with JSON and SSE, not RPC. That keeps
the boundary language-agnostic: a future Rust, JS, or Python service can replace
either side without changing the contract.

### Authentication with Cloudflare Access

The public gateway is protected by a Worker-level Cloudflare Access application.
Access runs at the edge, so it gates the SPA document, its static assets, and
`/api/*` before the Worker is invoked. The Worker also verifies the
`Cf-Access-Jwt-Assertion` header in `src/worker/access.ts` as defense in depth:
it checks the token signature, issuer, audience, and that the signed-in email is
`OWNER_EMAIL`. The guard fails closed, so a deployment without the Access vars
returns `500 access_not_configured` instead of becoming public.

Verification uses Hono's official `jwk` middleware from `hono/jwk`, backed by
`hono/jwt`: it handles the RS256 JWKS lookup, `kid` matching, `iss`/`aud`, and
the time claims. (`jwt` alone expects a static secret/public key, which does not
fit Access's rotating JWKS.) `jwk` reads a Bearer `Authorization` header, while
Access forwards the raw JWT in `Cf-Access-Jwt-Assertion`, so `access.ts` maps the
header before delegating to `jwk` and caches the JWKS fetch through the Workers
cache. Keep JWT verification in that module rather than hand-rolling it.

Access is an account-level resource, not part of `wrangler.jsonc`:

1. Enable Zero Trust and note the team domain
   (`https://<team>.cloudflareaccess.com`).
2. In **Workers & Pages → trails-web → Access**, choose **Protect this Worker
   behind Access** and **All traffic**.
3. Create an Allow policy with **Include → Emails → your address**. Do not use
   `Everyone` or a login-method-only policy. Choose email one-time PIN or an SSO
   provider such as Google/GitHub, and set the session duration.
4. Copy the application's **AUD tag** from the Access application under
   **Zero Trust → Access → Applications → Additional settings**, fill in
   `CF_ACCESS_TEAM_DOMAIN`, `CF_ACCESS_AUD`, and `OWNER_EMAIL` in
   `apps/web/wrangler.jsonc`, then run
   `pnpm --filter @app/web cf-typegen`.
5. Deploy. Confirm in a private window that the site redirects to the Access
   login and that `/api/health` is gated too.

The guard needs no local configuration: Vite development builds bypass it because
Cloudflare Access is not in front of `localhost`. The bypass is selected with
`import.meta.env.DEV`, so production builds always enforce it. Unit tests cover
both the bypass and the production paths.

For scripts and `curl`, the current guard is owner-email only, so it rejects
Access service tokens. If you later need machine access, add a Service Auth
policy and extend `access.ts` to accept the service-token `common_name` claim.
The Python service needs none of this: it has no route or `workers.dev` hostname
and is reachable only through the `CHAT` binding.

### Chat request guards

`POST /api/chat` is the only unsafe route. Before the handler buffers the body:

- Hono's `csrf` middleware rejects unsafe form-like requests whose
  `Origin`/`Sec-Fetch-Site` metadata says they come from another site. It checks
  only form-sendable content types and intentionally skips `application/json`,
  so the chat router applies the shared fetch-metadata guard to its JSON body.
- The body must be `application/json`; anything else returns
  `415 unsupported_media_type`.
- Hono's `bodyLimit` caps the raw body at 256 KiB and returns
  `413 chat_request_too_large`. It runs before the handler reads the body, so an
  oversized request is never buffered past the ceiling.
- The shared chat schema caps a conversation at 50 messages and 4,000 characters
  per message; a violation returns `400 invalid_chat_request`. The Pydantic
  models in the Python service mirror the same bounds.

### Start mode

The app uses the Solid Vite plugin's start mode (`solid({ start: true })`):
there is no `index.html` and no `render()` call. The plugin finds the
conventional `src/App.tsx` (root component) and `src/Document.tsx` (HTML
shell), then generates the document and the client entry around them. Views,
styles, integrations, and their stories live under `src/features/*/client/` and
`src/integrations/`.

`ssr` stays off, so the build is a static `dist/client` shell mounted by the
generated client entry — the Worker keeps serving it as assets. Setting
`ssr: true` switches the same `App` and `Document` to streaming SSR, which
would mean serving Solid's handler from the Worker instead.

### Map pane

The right-hand pane is a MapLibre GL JS map. It renders OpenFreeMap vector tiles
(the Liberty style) with a Mapterhorn hillshade, and draws the marked hiking
routes for the current viewport. `maplibre-gl` is imported lazily in
`onSettled`, so the first chat render does not pay for the map bundle.

Trails are loaded per slippy-map tile. When the map settles after a pan or zoom,
`apps/web/src/features/map/client/data/trails.ts` asks the gateway through the typed Hono
client for each missing tile, deduplicates in-flight requests, and keeps a
bounded union of the visited tiles in the GeoJSON source. A tile response is
cached in IndexedDB for seven days, so panning back does not issue another
request.

The gateway exposes `GET /api/trails?bbox=west,south,east,north`. It validates
and caps the box, queries the public Overpass API for `route=hiking` relations
and ways, converts the result to the map's GeoJSON shape, and stores the
response through Hono's cache middleware in the Worker's edge cache for 24
hours. Requests therefore stay same-origin for the browser; Overpass is never
called directly. Set the `OVERPASS_URL` variable in `apps/web/wrangler.jsonc` to
a self-hosted or commercial Overpass-compatible interpreter for production;
public instances rate-limit and may ban shared IPs.

`apps/web/src/features/map/client/data/trails-demo.geojson` is now only a fixture for the
Storybook and Playwright mocks. It is a small `route=hiking` extract around the
Polish Tatras; its README records the source and ODbL license. The production
layer can replace the Overpass proxy with a regional PMTiles archive built from
the same Geofabrik extract that feeds the router, so the drawn and routed
geometries stay identical. Routing is not wired up yet.

### Adding another JS worker

1. Create `services/<name>/` with its own `package.json` and `wrangler.jsonc`.
   pnpm picks it up automatically through the `services/*` workspace glob.
2. Deploy it on its own. Each Worker is a separate deployment.
3. Add a service binding to `apps/web/wrangler.jsonc`:

   ```jsonc
   "services": [
     { "binding": "CHAT", "service": "chat-python" },
     { "binding": "SEARCH", "service": "search-js" }
   ]
   ```

4. Add a router under the owning feature slice in `apps/web/src/features/*/worker`,
   mount it with `app.route()` in `apps/web/src/worker/index.ts`, and add its
   request/response schemas to `packages/contracts`.

Keep services single-purpose. If a feature needs durable state or background
work, put that in its own Worker (Durable Object, Queue consumer, Workflow) and
call it through a binding or queue rather than growing the gateway.

## Prerequisites

- Node.js `^22.22.1 || ^24.11.0 || >=26.0.0` and pnpm
- Vite+ is installed as a project dependency; run it as `pnpm exec vp`
- [uv](https://docs.astral.sh/uv/getting-started/installation/) for the Python
  service
- A Cloudflare account, with `pnpm exec wrangler login`

## Setup

```bash
pnpm install
uv sync --project services/chat-python
```

## Development

```bash
pnpm dev
```

This starts two processes:

- `vp dev` (Vite+) for the Solid client and the gateway Worker
  (`http://127.0.0.1:5173`)
- `uv run pywrangler dev` for the Python Worker (`http://127.0.0.1:8788`)

The Vite plugin does not support Python entrypoints, so the Python service runs
in its own command. Both are needed: the gateway resolves the `CHAT` service
binding to the locally running `chat-python` Worker. If the binding cannot find
the service, make sure the Python process is up before sending a chat request.

Python Workers cold-start in Pyodide, so the first request after a restart is
noticeably slower than later ones.

Useful individual commands:

```bash
pnpm dev:web
pnpm dev:chat
pnpm dev:storybook

# Regenerate Worker binding and runtime types after editing wrangler.jsonc
pnpm --filter @app/web cf-typegen

# Format, lint, and type check the JS/TS workspace
pnpm exec vp check

# Format check, lint, and type check the Python worker
pnpm check:py

# Find unused files, dependencies, and exports
pnpm knip

# Run the workspace test suite
pnpm test
# or: pnpm exec vp test

# Build and verify client/Worker bundle sizes against the baseline
pnpm size

# Record an intentional bundle size change
pnpm size:update

# Run the Playwright browser tests against the dev server
pnpm test:e2e

# Run check, tests, and Knip together
pnpm verify

# Build the Solid client and the gateway Worker
pnpm --filter @app/web build
```

`apps/web/worker-configuration.d.ts` is generated from `apps/web/wrangler.jsonc`
by `wrangler types`. Commit it and rerun `cf-typegen` after changing bindings or
vars; `pnpm --filter @app/web cf-typegen:check` verifies the checked-in file is
up to date.

Vite+ owns the JS toolchain: Vite/Rolldown for dev and build, Vitest for
tests, Oxlint and Oxfmt for lint/format, and Vite Task for staged files. Knip
checks for unused files, dependencies, and exports; its configuration lives in
`knip.jsonc` and its deliberate exceptions are documented there. The
`vite` import stays available as an alias of `@voidzero-dev/vite-plus-core`
through the pnpm catalog and overrides in `pnpm-workspace.yaml`. A pre-commit
hook runs `vp staged`, and `pnpm install` installs that hook through the
`prepare` script.

The Python worker follows the same shape with
[Ruff](https://docs.astral.sh/ruff/) for formatting and linting and
[ty](https://docs.astral.sh/ty/) for type checking, both run through `uv` so
their versions come from `services/chat-python/uv.lock`:

```bash
pnpm fmt:py     # format in place
pnpm lint:py    # lint only
pnpm fix:py     # apply lint fixes, then format
pnpm check:py   # format check + lint + type check
```

Ruff (`[tool.ruff]`) and ty (`[tool.ty]`) settings live in
`services/chat-python/pyproject.toml`. `pnpm verify` runs `pnpm check:py` after
`vp check`, and the pre-commit hook sends staged `.py` files to Ruff while
Vite+ handles the rest.

## Storybook

`apps/storybook` is a separate workspace app that documents `packages/ui` and
the web app. It exists as its own app so the Cloudflare Vite plugin and Worker
environment stay out of the preview; it has its own `vite.config.ts` with the
Solid and Tailwind plugins and the `@ui` alias.

```bash
pnpm dev:storybook      # http://127.0.0.1:6006
pnpm build:storybook    # static build in apps/storybook/storybook-static
```

Stories live beside the components they document:

- `packages/ui/src/components/ui/<name>/<name>.stories.tsx` — one file per
  `@app/ui` component
- `apps/web/src/features/**/client/**/*.stories.tsx` — app-level views such as `ChatView`

Each story file uses CSF 3 and imports its component relatively, so it stays
valid when the component moves. `@storybook/addon-docs` is enabled with
autodocs, so every component gets a Docs page built from Solid component-meta
docgen. The preview toolbar switches between the dark tokens the app ships and
the light tokens; Docs pages always preview in light.

The preview runs [MSW](https://mswjs.io/) through `msw-storybook-addon`. It
starts the generated service worker from `apps/storybook/public`, and a story
declares the Worker routes it needs under `parameters.msw`:

```tsx
parameters: {
  msw: { handlers: [chatHandler()] },
}
```

Handlers live beside the Worker routes in
`apps/web/src/features/chat/worker/chat.mocks.ts`, so a story and a test exercise the same
`/api/chat` SSE stream without booting the gateway Worker. Storybook's
`staticDirs` serves `apps/storybook/public` in dev and copies it into
`storybook-static` on build; rerun `pnpm --filter @app/storybook exec msw init
public --save` after upgrading MSW to refresh the worker script.

`packages/ui` and `apps/web` each depend on Storybook for types only; their
own `check` scripts type-check the collocated stories. `apps/storybook` holds
the runtime (config, dependencies, preview stylesheet) and only runs the
stories, so the Cloudflare Vite plugin stays out of the preview.

To document a new component, add `<name>.stories.tsx` next to it with the
`UI/<Name>` title.

## Testing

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

### Component accessibility tests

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

### End-to-end tests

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

#### Web Vitals budgets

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

### Bundle size regression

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

#### Why is a bundle big?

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

## Deploy

```bash
pnpm deploy
```

Order matters: the Python service is deployed before the entry Worker so the
`CHAT` binding target already exists. Under the hood this runs:

1. `pnpm --filter @app/web build` (runs `tsc --noEmit` and `vp build`)
2. `uv run --project services/chat-python pywrangler deploy`
3. `wrangler deploy` in `apps/web`

`@cloudflare/vite-plugin` is pinned to the stable v1 line. v2 is still beta and
replaces `wrangler.jsonc` with `cloudflare.config.ts` plus the `cf deploy` CLI;
revisit when it reaches general availability.

The gateway's `wrangler deploy` automatically uses the build output configuration
that `vite build` writes, so do not deploy the source config directly.

Access is an account-level Cloudflare resource, so `pnpm deploy` does not create
or update it. Configure the Worker-level Access application once in the
dashboard (or with the Access API) before pointing users at the deployment.

## Secrets and configuration

Secrets belong to the Worker that uses them:

```bash
# LLM keys, once the Python service calls a provider
pnpm exec wrangler secret put MODEL_API_KEY -c services/chat-python/wrangler.jsonc
```

The public gateway has no session secret to manage: Cloudflare Access issues and
signs the identity token. Its non-secret configuration values
(`CF_ACCESS_TEAM_DOMAIN`, `CF_ACCESS_AUD`, and `OWNER_EMAIL`) live in
`apps/web/wrangler.jsonc`. Local Vite development bypasses the guard
automatically; production builds always enforce it.

For local development, put secrets in `.dev.vars` beside the relevant
`wrangler.jsonc`. Only declare a binding or secret on the service that needs it.

Workers AI needs no key: declare the `AI` binding on `services/chat-python` when
you implement the model call.

## UI components

`packages/ui` (`@app/ui`) is the shared component library, built from
[Solid UI](https://www.solid-ui.com/docs) — copy-owned Solid 2 components on
Tailwind CSS 4 and UI SDK. Components are imported from explicit subpaths such
as `@app/ui/button` and `@app/ui/card`, and the theme from
`@app/ui/styles.css`.

```bash
# Add another component; the wrapper creates the component folder and export
pnpm ui:add dialog
```

The wrapper runs the Solid UI CLI, which writes a flat `dialog.tsx`, then moves
it to `packages/ui/src/components/ui/dialog/dialog.tsx`, creates the folder's
`index.ts`, and adds the `./dialog` entry to the `exports` map in
`packages/ui/package.json`. Use it as `@app/ui/dialog`. Add the story and
accessibility test next to the source. Tailwind scans the package through the
`@source` directive in `apps/web/src/styles.css`; the `@ui` alias is wired in
the app's Vite and TypeScript configs. See `packages/ui/README.md` for details.

## Internationalization

Copy lives in `apps/web/src/integrations/i18n/index.tsx`. The
`I18nContextProvider` wraps the app in `App.tsx`, and components read
translations through `useI18n()`:

```tsx
const { t, locale, setLocale } = useI18n();

<h1>{t("app.title")}</h1>;
```

The dictionary is nested and flattened at read time with
[`@solid-primitives/i18n`](https://primitives.solidjs.community/package/i18n);
`t` accepts `{{placeholder}}` arguments through `resolveTemplate`. Add a locale
by extending `Locale` and the `dictionaries` map, then call `setLocale`.

## Wire contract

Contracts are split by boundary:

- **Client ⇄ gateway** schemas live with the handler that serves them:
  `apps/web/src/features/chat/worker/contract.ts`,
  `apps/web/src/features/map/worker/contract.ts`, and
  `apps/web/src/worker/health.ts`. Handlers and client code import the same
  module, so request, response, and streamed-event validation cannot drift.
- **Gateway ⇄ Python** schemas live in `packages/contracts`:
  - `src/chat.ts` — Valibot schemas and inferred TypeScript types
  - `schema/chat.schema.json` — language-neutral JSON Schema
  - `fixtures/` — shared examples for tests on both sides
  - `services/chat-python/src/contracts.py` — Pydantic mirror

When the chat request or event changes, update the feature contract, the package
schemas, the JSON Schema, and the Pydantic models together, and add a fixture
that both test suites can load. Generating the Python models from the JSON
Schema is the next step if the contract starts growing.

Current SSE event shapes:

```jsonc
{ "type": "delta", "text": "partial answer" }
{ "type": "done" }
{ "type": "error", "message": "what went wrong" }
```

## Python Worker constraints

Python Workers run CPython through Pyodide inside a V8 isolate. That means:

- Pure-Python, PyEmscripten-wheel, and Pyodide-bundled packages work. Packages
  with arbitrary native extensions may not.
- Memory and CPU limits are the Workers limits, and Pyodide itself takes a slice
  of memory. Keep model calls and retrieval on Cloudflare services (Workers AI,
  Vectorize, AI Search) rather than pulling heavy ML libraries into the Worker.
- Package installation and bundling go through `pywrangler`, not plain
  `wrangler`.
- If a dependency truly cannot run in Pyodide, keep the `CHAT` boundary and move
  the implementation to a Container or an external service. The rest of the app
  does not change.

## What is still a stub

- `services/chat-python/src/chat.py` returns one SSE `error` event. Replace it
  with a Workers AI streaming call.
- Access is configured in the Cloudflare dashboard. The repository fails closed
  until `CF_ACCESS_TEAM_DOMAIN`, `CF_ACCESS_AUD`, and `OWNER_EMAIL` are filled in
  and the Worker is redeployed.
- No conversation persistence. Add D1/Vectorize/AI Search behind the service
  that owns the data.
