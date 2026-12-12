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
  The Vite runtime provides `c.env`, so vars such as `OVERPASS_URL` and the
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

## Hono middleware

Before hand-rolling middleware for authentication, JWT/JWK verification, cookies,
CORS, CSRF, caching, or similar, check the official Hono middleware docs at
`https://hono.dev/docs/middleware/builtin` and the relevant helper page. Prefer
the built-in `hono/*` module when it covers the requirement, and document any
small adapter needed for a non-standard header or runtime. Fetch a page as
Markdown with:

```bash
curl -H "Accept: text/markdown" https://hono.dev/docs/middleware/builtin/jwk
```

The Access guard in `apps/web/src/worker/access.ts` is the reference: it uses
`hono/jwk` for remote JWKS verification instead of a hand-written verifier.

Use the current helper APIs. Define typed middleware and handlers with
`defineMiddleware` and `defineHandler` from `hono/handler`, or the matching
`defineMiddleware`/`defineHandler` methods on a `createFactory()` instance. Do
not use `createMiddleware`, `factory.createMiddleware`, or
`factory.createHandlers`; they are deprecated. `vp check` enables
`typescript/no-deprecated`, so using a deprecated library API fails validation
instead of surviving until the next upgrade.

## Imports

Inside `apps/web`, import across folders with the `~/*` alias
(`~/integrations/hono-client/...`, `~/features/map/trails`) instead of climbing
out with `../../`. Keep `./` for files in the same directory. The alias is
defined in `apps/web/tsconfig.json` and `apps/web/vite.config.ts`, with matching
resolvers in the root `vite.config.ts` (for `vp test`) and
`apps/storybook/vite.config.ts`.

## Client → Worker requests

The browser must not call gateway routes with raw `fetch`. Use the shared,
typed Hono RPC client from `apps/web/src/integrations/hono-client`:

```ts
const honoClient = useHonoClientContext();
const response = await honoClient.api.trails.$get({ query: { bbox } });
```

Pass the client instance into non-component modules instead of creating another
one. Keep `fetch` for third-party origins (tiles, fonts, Overpass) and for code
running inside the Worker.

## Worker endpoint validation

Every Hono Worker endpoint that reads input (query string, params, headers, or
body) must validate it with a Valibot schema before using it. Do not hand-roll
type guards or parse JSON with raw `JSON.parse`.

- Client ⇄ Worker contracts live next to the handler that serves them, in
  `apps/web/src/features/<slice>/worker/contract.ts` (or beside a cross-cutting
  route such as `apps/web/src/worker/health.ts`). Define the schema, its
  inferred type, and any `parse*` helper there, then import that module from
  both the handler and the client.
- `packages/contracts` is reserved for wire contracts shared with a non-JS
  service, currently the gateway ⇄ Python chat payloads. Put a schema there only
  when the Python service also needs it, then export it from
  `packages/contracts/src/index.ts`. Compose when both apply: the chat feature
  contract builds HTTP/SSE framing over the payload schemas from `@app/contracts`.
- Validate queries and stored payloads with `v.safeParse` (or a small
  `parse*` helper) and return a `400` with a stable `{ error }` code when the
  input is invalid.
- Parse JSON text with a Valibot pipe: `v.pipe(v.string(), v.parseJson(), schema)`.
  The Worker must validate the `/api/chat` body this way before forwarding it to
  the Python service.
- The client must validate the same feature contract on responses and streamed
  events, so both sides of the wire speak one schema.
- Extend existing tests with an invalid-input case whenever a route gains a
  schema. Endpoints without request input (such as `/api/health`) should still
  build their response through a contract schema.

```ts
// Worker handler (features/chat/worker/handlers.ts)
import { parseChatRequestJson } from "./contract";

const request = parseChatRequestJson(await context.req.text());
if (!request) {
  return context.json({ error: "invalid_chat_request" }, 400);
}

// Map client (features/map/client/data/trails.ts)
import { parseTrailCollection } from "../../worker/contract";

const collection = parseTrailCollection(await response.json());
if (!collection) {
  throw new Error("Trail data response did not match the contract.");
}
```

## Worker types

Worker bindings and runtime globals come from
`apps/web/worker-configuration.d.ts`, generated by Wrangler. Do not hand-write
`Env`, `Fetcher`, `Cache`, or similar runtime types. Change `wrangler.jsonc`,
then run `pnpm --filter @app/web cf-typegen`; `cf-typegen:check` verifies the
checked-in file is current.

## UI

Always implement UI with the shared design system in `packages/ui`. Import
components from their explicit subpaths (`@app/ui/button`, `@app/ui/card`,
`@app/ui/badge`, `@app/ui/alert`, `@app/ui/spinner`, and so on) and compose them
with layout utilities. Do not hand-roll panels, buttons, inputs, badges, alerts,
or overlays when a design system component already exists.

When the design system is missing a component, add it from
[Solid UI](https://www.solid-ui.com/docs/components/) rather than writing an
ad-hoc version:

```bash
pnpm ui:add <component>
```

The wrapper runs the Solid UI CLI, moves the generated source into
`src/components/ui/<component>/`, creates its `index.ts`, and adds the
`./<component>` package export. Add the collocated story and accessibility test,
and update `packages/ui/README.md` when the component needs new setup. See
`packages/ui/README.md` for the full workflow.

## Solid 2.0

This project uses Solid 2.0 (`solid-js` 2.x with `@solidjs/web`). Components run once;
there is no re-render. Read `apps/web/node_modules/solid-js/CHEATSHEET.md` before writing Solid code,
especially its last section, "What changed from 1.x". (This pnpm workspace installs the Solid
packages under `apps/web/node_modules`.)

Rules that matter most:

- Props are read, never destructured: `props.name` inside JSX, a memo, or an effect.
  `function Comp({ name })` loses reactivity. Pass values, not accessors: `<Child count={count()} />`.
- `createEffect(compute, apply)` takes two functions. The first reads reactive values and
  returns a result; the second receives it and performs side effects. One argument is an error.
- Stores are written through the draft: `setStore(s => { s.user.name = "Ada" })`.
  There are no path setters and no `produce`.
- Read reactive values inside JSX, a memo, or an effect, never at the top of a component body.
- Do not write a signal or store from a memo, an effect's compute function, or a component body.
  Write from event handlers, `onSettled`, or actions.

Names that no longer exist, and what to use:

- `solid-js/web` -> `@solidjs/web`; `solid-js/store` -> `solid-js`
- `Suspense` -> `Loading`; `SuspenseList` -> `Reveal`; `ErrorBoundary` -> `Errored`
- `mergeProps` -> `merge`; `splitProps` -> `omit`; `unwrap` -> `snapshot`; `onMount` -> `onSettled`
- `createResource` -> an async `createMemo` or `createStore(fn)` read under `<Loading>`
- `createSelector` -> `createProjection`; `createComputed` -> `createMemo` or a two-function `createEffect`
- `batch` -> writes batch on a microtask (`flush()` applies them now); `on()` -> the compute half of `createEffect`
- `startTransition` / `useTransition` -> built in; `isPending()` reports an in-flight change
- `Index` -> `<For keyed={false}>`; `indexArray` -> `mapArray`; `createMutable` -> `createStore` with draft setters
- `onError` / `catchError` -> `<Errored>` or the `error` option of `createEffect`
- `classList` -> `class={{ active: isActive() }}`; `use:` directives -> `ref={factory(args)}`
- `Context.Provider` -> `<Context value={...}>`; `equalFn` -> `isEqual`; `getListener` -> `getObserver`

Tooling:

- Skills: `apps/web/node_modules/solid-js/skills/solid-2.0/SKILL.md` (primer),
  `apps/web/node_modules/solid-js/skills/reactivity-diagnostics/SKILL.md` (every warning code and its fix),
  `apps/web/node_modules/@solidjs/diagnostics/skills/agent-loops/SKILL.md` (capture evidence, assert budgets),
  `apps/web/node_modules/@solidjs/web/skills/server-components/SKILL.md` (server components and slots).
- A console warning with a bracketed code, such as `[REACTIVE_WRITE_IN_OWNED_SCOPE]`, is a defect.
  Look it up in the repair guide; do not suppress it.
- Verify a reactive change with `captureArtifact` and `expectNoDiagnostics` from `@solidjs/diagnostics`,
  or `POST /__solid/diagnostics` on the dev server with `{"method":"begin"}` ... `{"method":"end"}`.
- Lint with `eslint-plugin-solid/configs/v2` (or `v2-strict`).
- Docs: https://docs.solidjs.com/llms.txt; append `.md` to any page URL for its Markdown.
