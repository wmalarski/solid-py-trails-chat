# Feature slices (apps/web/src/features)

Each slice mirrors the two sides of the gateway when it owns routes:

- `client/` — Solid views, typed Hono client calls, collocated stories and
  accessibility tests.
- `worker/` — a small Hono router, its handlers, MSW mocks, and `contract.ts`.

`apps/web/src/worker/index.ts` only mounts those routers with `app.route()`.

Client views follow `apps/web/AGENTS.md` → Component size: one exported view per
file plus small, unexported named parts in the same file, each owning its own
markup, signals, and actions.

A client-only slice holds state shared across the app, such as
`workspace/client/workspace-tab-context.tsx`. Views read its provider with the
matching `use*` hook at the point of use; do not thread its actions down as
callback props. See `apps/web/AGENTS.md` → Contexts and prop drilling.

## Contracts

- Client ⇄ gateway contracts live next to the handler that serves them, in
  `worker/contract.ts` (or beside a cross-cutting route such as
  `apps/web/src/worker/health.ts`). Define the schema, its inferred type, and
  any `parse*` helper there, then import that module from both the handler and
  the client.
- `packages/contracts` is reserved for wire contracts shared with a non-JS
  service, currently the gateway ⇄ Python chat payloads. Put a schema there only
  when the Python service also needs it, then export it from
  `packages/contracts/src/index.ts`. Compose when both apply: the chat feature
  contract builds HTTP/SSE framing over the payload schemas from `@app/contracts`.
- Validate queries and stored payloads with `v.safeParse` (or a small `parse*`
  helper) and return a `400` with a stable `{ error }` code when the input is
  invalid.
- Parse JSON text with a Valibot pipe: `v.pipe(v.string(), v.parseJson(), schema)`.
  The Worker must validate the `/api/chat` body this way before forwarding it to
  the Python service.
- The client must validate the same feature contract on responses and streamed
  events, so both sides of the wire speak one schema.

## Handlers and tests

- Define typed middleware and handlers with `createFactory`/`defineHandler` from
  Hono, or `defineMiddleware`/`defineHandler` from `hono/handler`. Do not use
  `createMiddleware`, `factory.createMiddleware`, or `factory.createHandlers`;
  they are deprecated and `typescript/no-deprecated` fails the check.
- Keep MSW handlers beside the router (`<slice>.mocks.ts`) and reuse them in
  tests, stories, and e2e fixtures. Do not stub `fetch` in individual tests.
- Extend existing tests with an invalid-input case whenever a route gains a
  schema. Endpoints without request input (such as `/api/health`) should still
  build their response through a contract schema.

The full add/change recipe is the `add-worker-endpoint` skill.
