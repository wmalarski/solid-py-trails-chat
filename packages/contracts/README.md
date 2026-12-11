# Contracts

The wire contract between the Solid client, the gateway Worker, and the Python
service.

- `src/chat.ts` is the runtime source of truth for the chat contract: Valibot
  schemas plus inferred types.
- `src/trails.ts` is the runtime source of truth for the trail API: the `bbox`
  query pipe, GeoJSON schemas, and their `parse*` helpers.
- `src/health.ts` validates the Worker health payload.
- `schema/chat.schema.json` is the language-neutral mirror. Keep it aligned with
  `src/chat.ts`.
- `fixtures/` holds examples shared by tests on both sides.
- `services/chat-python/src/contracts.py` mirrors the same shapes in Pydantic.

When the contract changes, update all three and add or adjust a fixture. If the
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
