# Wire contract

Contracts are split by boundary:

- **Client ⇄ gateway** schemas live with the handler that serves them:
  `apps/web/src/features/chat/worker/contract.ts`,
  `apps/web/src/features/map/worker/contract.ts`, and
  `apps/web/src/worker/health.ts`. Handlers and client code import the same
  module, so request, response, and streamed-event validation cannot drift.
- **Gateway ⇄ Python** schemas live in `packages/contracts`:
  - `src/chat.ts` — Valibot schemas and inferred TypeScript types
  - `schema/chat.schema.json` — language-neutral JSON Schema
  - `fixtures/` — shared examples for tests on both sides
  - `services/chat-python/src/contracts.py` — Pydantic mirror

When the chat request or event changes, update the feature contract, the package
schemas, the JSON Schema, and the Pydantic models together, and add a fixture
that both test suites can load. Generating the Python models from the JSON
Schema is the next step if the contract starts growing.

Current SSE event shapes:

```jsonc
{ "type": "delta", "text": "partial answer" }
{ "type": "done" }
{ "type": "error", "message": "what went wrong" }
```

See [`packages/contracts/AGENTS.md`](../packages/contracts/AGENTS.md) for the
change checklist and the `wire-contract` skill for the full recipe.
