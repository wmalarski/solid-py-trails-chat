---
name: Wire Contract
description: Change the gateway-to-Python chat contract across Valibot, JSON Schema, Pydantic, fixtures, and the feature framing. Use when a chat request or SSE event shape changes.
---

# Change the wire contract

Read `packages/contracts/AGENTS.md` and `docs/contracts.md` first.

Only cross-language contracts belong in `packages/contracts`. Client ⇄ gateway
contracts stay in `apps/web/src/features/<slice>/worker/contract.ts`.

## Files to update together

1. `packages/contracts/src/chat.ts` — Valibot schemas and inferred types
2. `packages/contracts/schema/chat.schema.json` — language-neutral mirror
3. `services/chat-python/src/contracts.py` — Pydantic mirror
4. `packages/contracts/fixtures/` — shared examples for both test suites
5. `apps/web/src/features/chat/worker/contract.ts` — HTTP/SSE framing over the
   payload schemas from `@app/contracts`

## Rules

- Keep the TypeScript schema the source of truth; regenerate or hand-sync the
  JSON Schema and Pydantic models.
- Add or adjust a fixture both suites can load.
- The SSE framing is not part of the JSON Schema: one JSON object per `data:`
  line, blank line between events.
- Current events: `{ "type": "delta", "text": "..." }`, `{ "type": "done" }`,
  `{ "type": "error", "message": "..." }`.
- The Worker validates the `/api/chat` body with
  `v.pipe(v.string(), v.parseJson(), schema)` before forwarding it.

## Generate the Python models

```bash
uvx datamodel-codegen \
  --input packages/contracts/schema/chat.schema.json \
  --input-file-type jsonschema \
  --output services/chat-python/src/contracts.py
```

## Verify

```bash
pnpm test
pnpm check:py
```

Both sides of the wire must speak one schema; update the feature contract and
its tests in the same change.
