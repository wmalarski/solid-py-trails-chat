# Development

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

## Run the app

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

# Generate a D1 migration from the Drizzle schema
pnpm --filter @app/web db:generate

# Apply pending migrations to the local and production D1 databases
pnpm --filter @app/web db:migrate:local
pnpm --filter @app/web db:migrate:remote
```

`apps/web/worker-configuration.d.ts` is generated from `apps/web/wrangler.jsonc`
by `wrangler types`. Commit it and rerun `cf-typegen` after changing bindings or
vars; `pnpm --filter @app/web cf-typegen:check` verifies the checked-in file is
up to date.

## Database (D1 and Drizzle)

Saved route folders and plans live in the `prod-d1-trails` D1 database, bound to
the gateway Worker as `prod_d1_trails`. Drizzle owns the table definitions and
migration generation; Wrangler applies the SQL to D1.

- Schema: `apps/web/src/db/schema.ts`
- Generated migrations: `apps/web/drizzle/` (commit this directory)
- Client helper: `createDatabase(context.env.prod_d1_trails)` in
  `apps/web/src/db/client.ts`
- Wrangler config: `d1_databases[].migrations_dir` points at `drizzle` and
  `migrations_pattern` selects `drizzle/*/migration.sql`, so
  `wrangler d1 migrations apply` reads the Drizzle-generated files

Change the schema, then generate and apply:

```bash
# 1. Write an SQL migration from the schema change
pnpm --filter @app/web db:generate

# 2. Apply it to the local database used by `vp dev`
pnpm --filter @app/web db:migrate:local

# 3. Apply it to Cloudflare once the migration is reviewed
pnpm --filter @app/web db:migrate:remote
```

Running `vp dev` before `db:migrate:local` leaves the local D1 database empty,
so `/api/route-plans` fails until the migration is applied. Drizzle Kit v1
writes one `<timestamp>_<name>/migration.sql` folder per migration (the snapshot
sits beside it), so keep the folder layout intact when editing migration SQL.
`wrangler` tracks applied files in D1's `d1_migrations` table; do not run
`drizzle-kit migrate` or `drizzle-kit push` against the same database, or the
two histories will drift.

Worker tests exercise the real D1 binding through Miniflare:
`apps/web/src/test/d1.ts` starts an in-memory database and applies every
checked-in migration, so a schema change that was not generated fails the suite.

## Tooling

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
