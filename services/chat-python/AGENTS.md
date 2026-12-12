# Python chat service (services/chat-python)

Private Python Worker (`workers_dev: false`) reached only through the `CHAT`
service binding. Read `README.md` and `docs/architecture.md` for the seam.

## Constraints

Python Workers run CPython through Pyodide inside a V8 isolate:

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

## Contract mirror

`src/contracts.py` is the Pydantic mirror of the gateway ⇄ Python wire contract.
When a payload or SSE event changes, update it together with
`packages/contracts/src/chat.ts`, `packages/contracts/schema/chat.schema.json`,
and the fixtures. See `packages/contracts/AGENTS.md` or the `wire-contract`
skill.

## Commands

```bash
pnpm check:py   # ruff format check + ruff lint + ty
pnpm fix:py     # apply formatting and lint fixes
pnpm dev:chat   # pywrangler dev on http://127.0.0.1:8788
```

Ruff (`[tool.ruff]`) and ty (`[tool.ty]`) settings live in
`services/chat-python/pyproject.toml`.

`src/chat.py` currently returns one SSE `error` event; replace it with a Workers
AI streaming call. Workers AI needs no key: declare the `AI` binding on
`services/chat-python` when you implement the model call.
