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
│  ├─ src/integrations/       # shared integrations: Hono RPC, Waymarked Trails, i18n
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

## Quickstart

Prerequisites: Node.js `^22.22.1 || ^24.11.0 || >=26.0.0` and pnpm; Vite+ is
installed as a project dependency (`pnpm exec vp`); [uv](https://docs.astral.sh/uv/getting-started/installation/)
for the Python service; a Cloudflare account with `pnpm exec wrangler login`.

```bash
pnpm install
uv sync --project services/chat-python
pnpm dev
```

`pnpm dev` starts the Vite app and the gateway Worker on
`http://127.0.0.1:5173`, plus the Python chat service on
`http://127.0.0.1:8788`. Both are needed: the gateway resolves the `CHAT`
binding to the locally running `chat-python` Worker. See
[Development](docs/development.md) for individual commands and tooling.

## Documentation

- [Architecture](docs/architecture.md) — feature slices, one entry Worker,
  Access, chat guards, start mode, map, adding a worker, Python constraints.
- [Development](docs/development.md) — setup, dev servers, tooling, Storybook,
  internationalization.
- [Testing](docs/testing.md) — Vitest, accessibility, end-to-end, Web Vitals,
  bundle size.
- [Deploy](docs/deploy.md) — ordered deploy, Access setup, secrets.
- [Wire contract](docs/contracts.md) — gateway ⇄ Python payloads and SSE.
- [Python chat architecture](docs/python-chat-architecture.md) — chat agent
  design, model choice, and the PL/SK/CZ timetable pipeline.

UI components: [packages/ui/README.md](packages/ui/README.md).

Agents: start at [AGENTS.md](AGENTS.md).

## Status

- `services/chat-python/src/chat.py` returns one SSE `error` event. Replace it
  with a Workers AI streaming call.
- Access is configured in the Cloudflare dashboard. The repository fails closed
  until `CF_ACCESS_TEAM_DOMAIN`, `CF_ACCESS_AUD`, and `OWNER_EMAIL` are filled in
  and the Worker is redeployed.
- No conversation persistence. Add D1/Vectorize/AI Search behind the service
  that owns the data.
