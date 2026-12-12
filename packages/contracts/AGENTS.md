# Wire contract agent guide (packages/contracts)

Only cross-language contracts belong here: the gateway ⇄ Python chat payloads and
SSE events. Client ⇄ gateway contracts live in `apps/web` next to the handlers
that serve them.

- `src/chat.ts` is the runtime source of truth (Valibot schemas and inferred
  types).
- `schema/chat.schema.json` is the language-neutral mirror; keep it aligned.
- `fixtures/` holds examples shared by tests on both sides.
- `services/chat-python/src/contracts.py` mirrors the shapes in Pydantic.

## Change checklist

When the service contract changes, update all of these together:

1. `packages/contracts/src/chat.ts`
2. `packages/contracts/schema/chat.schema.json`
3. `services/chat-python/src/contracts.py`
4. `packages/contracts/fixtures/` (add or adjust an example)
5. `apps/web/src/features/chat/worker/contract.ts` (HTTP/SSE framing over the
   payload schemas)

Run the JS and Python test suites. If the schema grows, generate the Python
models from the JSON Schema instead of maintaining them by hand:

```bash
uvx datamodel-codegen \
  --input packages/contracts/schema/chat.schema.json \
  --input-file-type jsonschema \
  --output services/chat-python/src/contracts.py
```

The SSE framing itself is not part of the JSON Schema: one JSON object per
`data:` line, blank line between events. The full recipe is the `wire-contract`
skill.
