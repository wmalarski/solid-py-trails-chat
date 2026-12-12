---
name: Bundle Size
description: Triage and record client or Worker bundle-size changes with pnpm size and pnpm size:why. Use when a build grows, a budget fails, or an intentional size change needs a baseline update.
---

# Bundle size

Read `docs/testing.md` for the budgets and baseline format.

## Check

```bash
pnpm size
```

This builds the client and Worker, checks Size Limit budgets from
`apps/web/.size-limit.mjs`, and compares each bundle to
`apps/web/bundle-size.baseline.json`. Sizes are brotli, because that is what
Cloudflare serves.

Bundles: `client: initial JS`, `client: initial CSS`, `client: initial load`,
`client: lazy maplibre`, `client: lazy maplibre worker`, `client: all assets`,
`worker: bundle`.

## Attribute growth

```bash
pnpm size:why
```

Runs an analysis build with hidden source maps and attributes every minified byte
to a package and module. It is analysis-only: it removes the maps it generates,
and the next `pnpm size` rebuilds production output. Raw stats stay in
`apps/web/.size-report/*.json`; drop one into the Rollup Visualizer viewer for a
treemap. `--top <n>` limits rows; `--json` prints a report.

## Fix

Prefer removing the cause over raising the limit:

- check for accidental imports of a lazy chunk into the entry;
- use the type-only import for types;
- keep `maplibre-gl` lazy in `onSettled`;
- avoid adding a dependency for a small helper.

## Record an intentional change

Only after confirming the growth is intended:

```bash
pnpm size:update
```

Review the updated `apps/web/bundle-size.baseline.json` and include it in the
same change. Keep entry names in `.size-limit.mjs` stable; they are baseline keys.

Useful flags: `node scripts/bundle-size.mjs --no-build` re-measures an existing
build, `--tolerance 2` allows up to 2% growth, and `--json` prints a
machine-readable report.
