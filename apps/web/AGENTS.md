# Gateway app (apps/web)

Rules for the Solid 2 client and the Hono gateway Worker. Read `README.md` and
`docs/architecture.md` for the shape of the app. Feature-level rules live in
`src/features/AGENTS.md`; end-to-end rules live in `e2e/AGENTS.md`.

## Solid 2.0

This project uses Solid 2 (`solid-js` 2.x with `@solidjs/web`). Components run
once; there is no re-render. Read `apps/web/node_modules/solid-js/CHEATSHEET.md`
before writing Solid code, especially its last section, "What changed from 1.x".
(This pnpm workspace installs the Solid packages under `apps/web/node_modules`.)

Rules that matter most:

- Props are read, never destructured: `props.name` inside JSX, a memo, or an
  effect. `function Comp({ name })` loses reactivity. Pass values, not accessors:
  `<Child count={count()} />`.
- `createEffect(compute, apply)` takes two functions. The first reads reactive
  values and returns a result; the second receives it and performs side effects.
  One argument is an error.
- Stores are written through the draft: `setStore(s => { s.user.name = "Ada" })`.
  There are no path setters and no `produce`.
- Read reactive values inside JSX, a memo, or an effect, never at the top of a
  component body.
- Seed local editable state with the writable-derived form,
  `createSignal(() => source())`, and pass an accessor to helpers instead of a
  snapshot. Keep `initial*`/`default*` only for deliberate one-time snapshots:
  Solid's reactivity lint exempts those names, so a reactive source must stay
  named for its data (`sourcePoints`, not `initialPoints`).
- Do not write a signal or store from a memo, an effect's compute function, or a
  component body. Write from event handlers, `onSettled`, or actions.
- Do not model a user command as a signal write plus an effect that reacts to it.
  Call the imperative API from the event handler and share the handle (map
  instance, DOM ref) through context; keep signals for state the UI renders. See
  the `solid-2` skill, "Commands are not state".

The full 1.x → 2.0 rename map, diagnostics, and tooling are in the `solid-2`
skill; load it when you need the reference.

## Contexts and prop drilling

Share app state and the actions that mutate it through context, not through
callbacks threaded down the tree. A provider owns the state above the panels
that need it (see `WorkspaceTabProvider` and `ChatRouteSelectionProvider`); the
component that fires an action reads the consumer hook where the action is used:
a row button, a toolbar, a form submit.

- Do not add or forward callbacks such as `onOpenRoute`, `onNewRoute`,
  `onUseInChat`, `isInChatContext`, or a tab setter through intermediate
  components. Read `useWorkspaceTab()`, `useChatRouteSelection()`, or the owning
  slice's hook in the component that needs it.
- Pass domain data (`route`, `folder`, form values) as props. Pass behavior and
  shared state through context.
- Before adding a callback prop, check whether an existing context already
  exposes the state or action it would forward.
- Keep the provider above every consumer. Hooks such as `useWorkspaceTab` throw
  when their provider is missing, so wrap tests and stories in the providers too.

## Component size

There is no line-count limit. Split a view when it has more than one job, not
when it crosses a number. A component should have one reason to change: a form,
a row, a toolbar, an empty state, an error banner. `route-library-panel.tsx` is
the reference: `RouteRow`, `FolderSection`, `NewFolderForm`, and
`RouteLibraryBody` each own their markup, signals, and actions in one file, and
only `RouteLibraryPanel` is exported.

Split when any of these is true:

- The returned JSX has separate regions (toolbar, list, footer, dialog) that read
  better as named elements.
- A `<For>` body or `<Show>` branch grows past a few lines, or nests another
  `<For>`.
- Independent clusters of local state live together, such as an open flag, a
  draft value, and a confirmation flag that only one region uses.
- A handler written inside JSX needs more than a couple of statements, or the
  same markup or badge cluster appears twice.
- The component's job needs an "and" to describe: it renders the list and edits
  a folder and confirms a delete.

When you split:

- Keep the parts in the same file as unexported components with `PascalCase`
  names that read as `<Feature><Part>` (`RouteRow`, `FolderSection`). Move one to
  its own module only when another view imports it or the file would hold two
  exported views. One exported view plus a few private parts is better than a
  folder of tiny modules.
- Put each piece's own signals and handlers in that piece. Read its context hooks
  (`useRouteWorkspace`, `useChatRouteSelection`, `useI18n`) where the state or
  action is used instead of collecting them in the parent and passing them down.
- Keep in the parent only the state shared by several children or meant to
  outlive them (a selection, a streaming transcript, a filtered list). Derive
  everything else with `createMemo` or a plain function.
- Do not build a callback-prop chain to make a split work. If a child needs a
  parent action plus three of the parent's values, the state belongs in a
  context (see above), or the split is in the wrong place.
- Extract repeated markup into a concrete named part. Do not add a generic
  wrapper with variant flags until a second shape actually exists.
- Keep pure computation (grouping, formatting, request shaping) in a plain
  function or a `*.ts` module, not inline in JSX or an event handler.
- Declare the parts at module scope, never inside another component's body, and
  keep one order in the file: private parts first, exported view last.
- Keep stories and accessibility tests on the exported view. Private parts get
  their coverage through it.
- Do not restructure the CLI-owned primitives in
  `packages/ui/src/components/ui/<component>/` to fit a screen; compose them into
  named feature parts instead.

```tsx
// One file: the exported view plus the parts it renders.
export const RouteLibraryPanel = () => (
  <Card>
    <CardHeader>…</CardHeader>
    <CardContent>
      <RouteLibraryBody />
    </CardContent>
  </Card>
);

const RouteLibraryBody = () => {
  const workspace = useRouteWorkspace();
  const sections = createMemo(() => groupByFolder(workspace.routes(), workspace.folders()));
  return <For each={sections()}>{(section) => <FolderSection section={section()} />}</For>;
};

const FolderSection = (props: { section: FolderSectionData }) => {
  const { t } = useI18n();
  const [renaming, setRenaming] = createSignal(false);
  // …
};
```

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
one. Keep `fetch` for third-party origins (tiles, fonts, trail data) and for
code running inside the Worker.

## Worker types

Worker bindings and runtime globals come from
`apps/web/worker-configuration.d.ts`, generated by Wrangler. Do not hand-write
`Env`, `Fetcher`, `Cache`, or similar runtime types. Change `wrangler.jsonc`,
then run `pnpm --filter @app/web cf-typegen`; `cf-typegen:check` verifies the
checked-in file is current.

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
Keep JWT verification in that module rather than hand-rolling it.

Use the current helper APIs. Define typed middleware and handlers with
`defineMiddleware` and `defineHandler` from `hono/handler`, or the matching
`defineMiddleware`/`defineHandler` methods on a `createFactory()` instance. Do
not use `createMiddleware`, `factory.createMiddleware`, or
`factory.createHandlers`; they are deprecated. `vp check` enables
`typescript/no-deprecated`, so using a deprecated library API fails validation
instead of surviving until the next upgrade.

## Feature slices

`apps/web/src` is split into feature slices under `src/features`, each with a
`client/` side and a `worker/` side. The root `src/worker/index.ts` only mounts
each slice's router with `app.route()`. See `src/features/AGENTS.md` for the
contract and handler rules, and use the `add-worker-endpoint` skill when adding a
route.
