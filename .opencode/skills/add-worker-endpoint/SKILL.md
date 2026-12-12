---
name: Add Worker Endpoint
description: Add or change a Hono gateway endpoint in apps/web, with a Valibot contract, handler, MSW mocks, typed client call, and tests. Use when adding a route, query schema, request body, or response shape.
---

# Add a Worker endpoint

Read `apps/web/AGENTS.md` and `apps/web/src/features/AGENTS.md` first for the
gateway rules.

## 1. Pick the slice

Put the route in `apps/web/src/features/<slice>/worker/`. A cross-cutting route
such as health lives beside the entry, e.g. `apps/web/src/worker/health.ts`.

## 2. Define the contract

In `apps/web/src/features/<slice>/worker/contract.ts`, define the Valibot
schema, its inferred type, and a `parse*` helper. Import this module from both
the handler and the client so the wire cannot drift.

```ts
import * as v from "valibot";

export const trailQuerySchema = v.object({
  bbox: v.pipe(v.string(), v.regex(/^-?\d+(\.\d+)?(,-?\d+(\.\d+)?){3}$/)),
});

export type TrailQuery = v.InferOutput<typeof trailQuerySchema>;

export function parseTrailQuery(input: unknown) {
  const result = v.safeParse(trailQuerySchema, input);
  return result.success ? result.output : null;
}
```

- Validate queries and stored payloads with `v.safeParse` and return `400` with a
  stable `{ error }` code on failure.
- Parse JSON text with a pipe: `v.pipe(v.string(), v.parseJson(), schema)`.
- For a schema the Python service also needs, put the payload schema in
  `packages/contracts` and compose the HTTP/SSE framing here.
- The client must validate the same contract on responses and streamed events.

## 3. Write the handler

Use `createFactory(...).defineHandler(...)` (or `defineHandler` from
`hono/handler`) so the Worker `Env` stays typed. Do not use `createMiddleware`
or `factory.createHandlers`.

```ts
import { createFactory } from "hono/factory";

import { parseTrailQuery } from "./contract";

const factory = createFactory<{ Bindings: Env }>();

export const getTrails = factory.defineHandler((context) => {
  const query = parseTrailQuery(context.req.query());
  if (!query) {
    return context.json({ error: "invalid_bbox" }, 400);
  }
  // ...
});
```

Mount the slice router in `apps/web/src/worker/index.ts` with `app.route()`.

## 4. Add mocks and tests

- Add MSW handlers beside the router (`<slice>.mocks.ts`) so tests, stories, and
  e2e fixtures share them. Do not stub `fetch` in individual tests.
- Cover the valid path and an invalid-input case for every new schema.
- Endpoints without input (such as `/api/health`) should still build their
  response through a contract schema.

## 5. Wire the client

Call the gateway through the typed Hono RPC client from
`apps/web/src/integrations/hono-client`, and validate the response with the same
`parse*` helper:

```ts
const response = await honoClient.api.trails.$get({ query: { bbox } });
const collection = parseTrailCollection(await response.json());
if (!collection) {
  throw new Error("Trail data response did not match the contract.");
}
```

## 6. Verify

```bash
pnpm hono routes src/worker/index.ts
pnpm hono request /api/<route>
pnpm test
pnpm knip
```
