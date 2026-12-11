# Contracts

The wire contract between the gateway Worker and the Python chat service.

- `src/chat.ts` is the runtime source of truth for the chat payloads the
  gateway forwards to the Python service and the SSE events it relays back.
- `schema/chat.schema.json` is the language-neutral mirror. Keep it aligned with
  `src/chat.ts`.
- `fixtures/` holds examples shared by tests on both sides.
- `services/chat-python/src/contracts.py` mirrors the same shapes in Pydantic.

Only cross-language contracts belong here. Client ⇄ gateway contracts live in
`apps/web` next to the handlers that serve them:

- `apps/web/src/features/chat/worker/contract.ts` — HTTP/SSE framing for
  `/api/chat`
- `apps/web/src/features/map/worker/contract.ts` — trail `bbox` query and
  GeoJSON response
- `apps/web/src/worker/health.ts` — `/api/health` payload

When the service contract changes, update the TypeScript schemas, the JSON
Schema, and the Pydantic models together, and add or adjust a fixture. If the
schema grows, generate the Python models from the JSON Schema instead of
maintaining them by hand:

```bash
uvx datamodel-codegen \
  --input packages/contracts/schema/chat.schema.json \
  --input-file-type jsonschema \
  --output services/chat-python/src/contracts.py
```

The SSE framing itself is not part of the JSON Schema: one JSON object per
`data:` line, blank line between events.
