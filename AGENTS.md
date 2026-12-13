<!--VITE PLUS START-->

# Using Vite+, the Unified Toolchain for the Web

This project is using Vite+, a unified toolchain built on top of Vite, Rolldown, Vitest, tsdown, Oxlint, Oxfmt, and Vite Task. Vite+ wraps runtime management, package management, and frontend tooling in a single global CLI called `vp`. Vite+ is distinct from Vite, and it invokes Vite through `vp dev` and `vp build`. Run `vp help` to print a list of commands and `vp <command> --help` for information about a specific command.

Docs are local at `node_modules/vite-plus/docs` or online at https://viteplus.dev/guide/.

## Built-in Commands vs Scripts

`vp <name>` runs a built-in command. `vp run <name>` runs a `package.json` script or a `vite.config.ts` task. Scripts cannot overwrite built-ins, so `vp dev` and `vp run dev` may do different things. Check `package.json` and `vite.config.ts` first, and run `vp run <name>` when the project defines a script or task with that name.

## Running Scripts

Run TypeScript and JavaScript files with `vpx <file>`, for example `vpx ./scripts/seed.ts --dry-run`. It handles enums, decorators, JSX, and tsconfig `paths`, so do not add `tsx` or `ts-node` to run scripts. `vpx --watch <file>` reruns the file when a file it uses changes, in place of `tsx watch`. `vp node <file>` runs plain Node.js.

## Tool Versions

Run `vp toolchain` to show versions and relationships in the active Vite+
release. Add a tool name to select part of the graph. For example, run
`vp toolchain vite`. Use `--global` to ignore the local `vite-plus` package. Use
`vp why <package>` to show the package-manager dependency graph.

## Review Checklist

- [ ] Run `vp install` after pulling remote changes and before getting started.
- [ ] Run `vp check` and `vp test` to format, lint, type check and test changes.
- [ ] Check if there are `vite.config.ts` tasks or `package.json` scripts necessary for validation, run via `vp run <script>`.
- [ ] If setup, runtime, or package-manager behavior looks wrong, run `vp env doctor` and include its output when asking for help.

<!--VITE PLUS END-->

# Trails Chat agent guide

Trails Chat is a Solid 2 single-page app on Cloudflare Workers, with a private
Python chat service reached through a service binding. `README.md` introduces the
project; `docs/` holds architecture, setup, testing, and deploy detail. This file
holds the rules that apply to every task and points to the rest.

## Where to look

| Task                                             | Read                               | Skill                 |
| ------------------------------------------------ | ---------------------------------- | --------------------- |
| Architecture and rationale                       | `docs/architecture.md`             | —                     |
| Setup, dev servers, and tooling                  | `docs/development.md`              | —                     |
| Tests, accessibility, e2e, Web Vitals            | `docs/testing.md`                  | `e2e-performance`     |
| Bundle-size regression                           | `docs/testing.md`                  | `bundle-size`         |
| Gateway code: Solid 2, components, imports, Hono | `apps/web/AGENTS.md`               | `solid-2`             |
| Feature slices and endpoint validation           | `apps/web/src/features/AGENTS.md`  | `add-worker-endpoint` |
| Shared UI component library                      | `packages/ui/AGENTS.md`            | `add-ui-component`    |
| Drizzle schema, migrations, and queries          | `apps/web/drizzle.config.ts`       | `drizzle`             |
| Gateway ⇄ Python wire contract                   | `packages/contracts/AGENTS.md`     | `wire-contract`       |
| Python Worker constraints                        | `services/chat-python/AGENTS.md`   | —                     |
| Chat agent design and transit data               | `docs/python-chat-architecture.md` | —                     |
| Deploy, secrets, Access                          | `docs/deploy.md`                   | —                     |

Skills live in `.opencode/skills/` and `.agents/skills/`; load one with the
`skill` tool when the task matches its description. Nested `AGENTS.md` files load
when you read a file in that area, so each area keeps its own rules.

## Invariants

- `apps/web` is the only public origin. The Python service has no route or
  `workers.dev` hostname and is reached only through the `CHAT` service binding.
- The browser must not call gateway routes with raw `fetch`. Use the typed Hono
  RPC client from `apps/web/src/integrations/hono-client`; keep `fetch` for
  third-party origins and for code running inside the Worker.
- Every Worker endpoint validates its input with a Valibot schema. Client ⇄
  gateway contracts live beside the handler in `worker/contract.ts`; only
  cross-language contracts go in `packages/contracts`.
- Worker bindings and runtime globals come from the generated
  `apps/web/worker-configuration.d.ts`. Do not hand-edit it; change
  `wrangler.jsonc` and run `pnpm --filter @app/web cf-typegen`.
- Build UI from `packages/ui` (`@app/ui`) components on Tailwind CSS 4. Do not
  hand-roll panels, buttons, inputs, badges, alerts, or overlays when a
  design-system component already exists.
- Read the Solid 2 rules in `apps/web/AGENTS.md` before writing components.
- Share state and actions through a context provider, and call the consumer hook
  in the component that uses them. Do not drill callbacks such as `onOpen…`,
  `onUse…`, or tab setters through intermediate components. See
  `apps/web/AGENTS.md` → Contexts and prop drilling.
- Keep a view decomposed: one exported component plus small, named private parts
  in the same file, each owning its markup, signals, and actions. Split by
  responsibility, not line count. See `apps/web/AGENTS.md` → Component size.
- Treat a console warning with a bracketed code, such as
  `[REACTIVE_WRITE_IN_OWNED_SCOPE]`, as a defect. Look it up in the repair guide;
  do not suppress it.

## Verification

Run these before considering a change complete (or run `pnpm verify` for all of
them):

- `vp check` — format, lint, and type check the JS/TS workspace.
- `pnpm --filter @app/web cf-typegen:check` — ensure
  `apps/web/worker-configuration.d.ts` matches `apps/web/wrangler.jsonc`. Run
  `pnpm --filter @app/web cf-typegen` after changing bindings or vars.
- `pnpm check:py` — Ruff format check, Ruff lint, and ty type check for
  `services/chat-python`. Use `pnpm fix:py` to apply formatting and lint fixes.
- `pnpm knip` — find unused files, dependencies, and exports. Fix the findings;
  add a documented exception to `knip.jsonc` only when the usage is real but
  not statically visible (for example a tool loaded by path).
- `pnpm test` — or `vp test`.
- `pnpm size` — build the client and Worker, check bundle budgets, and compare
  against `apps/web/bundle-size.baseline.json`. Run `pnpm size:update` only for
  an intentional size change, and include the baseline diff in the change.
  `pnpm size:why` attributes the change to packages and modules; it is
  analysis-only and writes raw stats to `apps/web/.size-report/`.

Keep `knip.jsonc` in sync with the workspace: new package scripts, entry
points, or tooling that Knip cannot detect should be represented there rather
than left as unexplained output.

<!-- hono-cli:start -->

## Hono CLI

Check the gateway Worker without starting a dev server. Run the CLI from the
repo root; the `hono` script forwards to `apps/web`, where the Worker and its
bindings live.

- `pnpm hono routes src/worker/index.ts` — list the mounted routes.
- `pnpm hono request /api/health` — send one request through `app.request()`.
  The Vite runtime provides `c.env`, so vars such as `TRAILS_API_URL` and the
  `CHAT` service binding are available.
- `pnpm hono batch -` — send a JSONL flow of requests and expectations on
  stdin, and rerun it until `failed: 0`.
- `pnpm hono snapshot src/worker/index.ts` — capture current GET behavior as
  batch lines before a refactor, then rerun them with `pnpm hono batch -`.

Commands print JSON: `{ "ok": true, "data": ... }` on success and
`{ "ok": false, "error": { ... } }` on failure. Add `--runtime workerd` to run
in the real Workers runtime. Run `pnpm hono --help` for the full command list,
and fetch `https://hono.dev/llms.txt` with `Accept: text/markdown` for docs.
<!-- hono-cli:end -->
