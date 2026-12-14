/**
 * Performance budgets for the built client and the gateway Worker.
 *
 * Run `pnpm size` to build, measure with brotli, and compare against
 * `bundle-size.baseline.json`. `pnpm size:update` records an intended change.
 * Limits sit roughly 5-8% above the measured size, so ordinary edits do not
 * trip the absolute budget; the baseline catches the first byte of growth.
 *
 * @type {import("size-limit").SizeLimitConfig}
 */
export default [
  {
    // The entry chunk the Solid start plugin generates from App.tsx. The
    // tabs, the route workspace, and the chat route combobox add the UI SDK's
    // popup, listbox, and positioning foundations, the sortable list adds its
    // reorder and drag behavior (~4 kB brotli), the route card actions menu
    // adds the menu primitive (~8 kB brotli), and the shared scroll areas add
    // the scroll area primitive (~5 kB brotli).
    name: "client: initial JS",
    path: "dist/client/assets/virtual_solid-ssr-entry-client-*.js",
    limit: "163 kB",
  },
  {
    // Tailwind output loaded by the document before first paint.
    name: "client: initial CSS",
    path: "dist/client/assets/virtual_solid-ssr-entry-client-*.css",
    limit: "19.8 kB",
  },
  {
    // What the browser downloads before the first render.
    name: "client: initial load",
    path: [
      "dist/client/assets/virtual_solid-ssr-entry-client-*.js",
      "dist/client/assets/virtual_solid-ssr-entry-client-*.css",
    ],
    limit: "183 kB",
  },
  {
    // Loaded lazily when the map pane mounts (see README, "Map pane").
    name: "client: lazy maplibre",
    path: "dist/client/assets/maplibre-gl-*.js",
    limit: "265 kB",
  },
  {
    // MapLibre's web worker; also lazy.
    name: "client: lazy maplibre worker",
    path: "dist/client/assets/maplibre-gl-worker-*.mjs",
    limit: "132 kB",
  },
  {
    // Catches new or unexpectedly large files (fonts, images, stray chunks).
    name: "client: all assets",
    path: "dist/client/assets/**/*",
    limit: "648 kB",
  },
  {
    // The Worker upload; it is cold-started on every isolate.
    // Drizzle 1's SQLite query builder and D1 driver account for roughly 39 kB
    // (brotli) of this bundle. The route preview adds the BRouter proxy, the
    // geometry simplification and elevation math, and their contract schemas,
    // so the limit covers the ORM, routing, and headroom.
    name: "worker: bundle",
    path: "dist/trails_web/index.js",
    limit: "80 kB",
  },
];
