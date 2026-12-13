---
name: Solid 2 Reference
description: Reference for writing Solid 2 code in this repo, including the 1.x-to-2.0 rename map, diagnostics, and vendored skills. Use when writing or fixing Solid components, signals, stores, effects, or reactivity warnings.
---

# Solid 2 reference

This project uses Solid 2 (`solid-js` 2.x with `@solidjs/web`). Components run
once; there is no re-render. The short rules live in `apps/web/AGENTS.md`.

## Read first

- `apps/web/node_modules/solid-js/CHEATSHEET.md`, especially "What changed from 1.x".
- `apps/web/node_modules/solid-js/skills/solid-2.0/SKILL.md` (primer).
- `apps/web/node_modules/solid-js/skills/reactivity-diagnostics/SKILL.md` (every
  warning code and its fix).
- `apps/web/node_modules/@solidjs/diagnostics/skills/agent-loops/SKILL.md`
  (capture evidence, assert budgets).
- `apps/web/node_modules/@solidjs/web/skills/server-components/SKILL.md` (server
  components and slots).

Docs: https://docs.solidjs.com/llms.txt; append `.md` to any page URL for its
Markdown.

## Names that no longer exist, and what to use

- `solid-js/web` -> `@solidjs/web`; `solid-js/store` -> `solid-js`
- `Suspense` -> `Loading`; `SuspenseList` -> `Reveal`; `ErrorBoundary` -> `Errored`
- `mergeProps` -> `merge`; `splitProps` -> `omit`; `unwrap` -> `snapshot`;
  `onMount` -> `onSettled`
- `createResource` -> an async `createMemo` or `createStore(fn)` read under
  `<Loading>`
- `createSelector` -> `createProjection`; `createComputed` -> `createMemo` or a
  two-function `createEffect`
- `batch` -> writes batch on a microtask (`flush()` applies them now); `on()` ->
  the compute half of `createEffect`
- `startTransition` / `useTransition` -> built in; `isPending()` reports an
  in-flight change
- `Index` -> `<For keyed={false}>`; `indexArray` -> `mapArray`; `createMutable` ->
  `createStore` with draft setters
- `onError` / `catchError` -> `<Errored>` or the `error` option of `createEffect`
- `classList` -> `class={{ active: isActive() }}`; `use:` directives ->
  `ref={factory(args)}`
- `Context.Provider` -> `<Context value={...}>`; `equalFn` -> `isEqual`;
  `getListener` -> `getObserver`

## Rules that matter most

- Props are read, never destructured. Pass values, not accessors.
- `createEffect(compute, apply)` takes two functions.
- Stores are written through the draft: `setStore(s => { s.user.name = "Ada" })`.
- Read reactive values inside JSX, a memo, or an effect, never at the top of a
  component body.
- Do not write a signal or store from a memo, an effect's compute function, or a
  component body. Write from event handlers, `onSettled`, or actions.
- Do not turn a user command into a signal plus an effect. Call the imperative
  API in the event handler (see "Commands are not state").

## Commands are not state

A command — "show this route", "focus this field", "scroll to the end", "play"
— is not state. Do not write it to a signal and react with `createEffect`.

```ts
// Wrong: the click writes a request, an invisible caller replays it later.
const [request, setRequest] = createSignal<Bounds | null>(null);
createEffect(
  () => request(),
  (bounds) => map()?.fitBounds(bounds),
);
// onClick={() => setRequest(bounds)}

// Right: the click calls the imperative API it actually triggers.
// onClick={() => showRoute(points)}  ->  map.fitBounds(bounds)
```

Why it matters: the effect is a second caller that runs after a flush, cannot
tell a fresh request from a replayed one, and fires again when the map instance
or any other dependency changes. The handler call is traceable, synchronous, and
runs exactly once.

Share the handle, not the request, when the command crosses components:

- The provider owns `Accessor<Handle | undefined>` and the command that uses it.
- The component that creates the handle publishes it (`setMap(created)` on load,
  `setMap(undefined)` on teardown).
- The button calls the command in `onClick` and reads the accessor only to
  reflect readiness: `disabled={!map()}`.
- Seed the handle for tests and stories (`initialMap`), then assert on the
  handle's method (`expect(fitBounds).toHaveBeenCalledWith(...)`) instead of
  probing a signal.

Continuous mirroring is the valid effect use: `createEffect` that copies state
the map must draw (route data, the URL viewport, viewport trails) is
synchronization, not a one-shot intent.

## Diagnostics

- A console warning with a bracketed code, such as
  `[REACTIVE_WRITE_IN_OWNED_SCOPE]`, is a defect. Look it up in the repair guide;
  do not suppress it.
- Verify a reactive change with `captureArtifact` and `expectNoDiagnostics` from
  `@solidjs/diagnostics`, or `POST /__solid/diagnostics` on the dev server with
  `{"method":"begin"}` ... `{"method":"end"}`.
- Lint with `eslint-plugin-solid/configs/v2` (or `v2-strict`).
