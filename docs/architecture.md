# Architecture

Trails Chat is a Solid 2 single-page app on Cloudflare Workers. The browser talks
only to `apps/web`; a private Python chat service sits behind a service binding.
See the [README](../README.md) for the repository shape and
[Development](development.md) for commands.

## Feature slices

`apps/web/src` is split into feature slices under `src/features`. Each slice
mirrors the two sides of the gateway in `client/` (Solid views, typed client
calls, collocated stories) and `worker/` (a small Hono router plus its
handlers). The root `src/worker/index.ts` only mounts those routers with
`app.route()`, and handlers use `createFactory`/`defineHandler` from Hono so
they keep the Worker `Env` type outside the router file. Each slice keeps its
client-facing contract next to the router (`worker/contract.ts`), while
`packages/contracts` only holds the wire schema shared with the Python service.
Cross-cutting code stays in `src/integrations` (Hono RPC client, i18n, Waymarked
Trails client), and cross-cutting Worker middleware lives beside the entry in
`src/worker/middleware.ts`, with reusable request guards such as JSON media-type,
origin, and body-size checks in `src/worker/request-guards.ts`; map-level trail
types live in the map slice.

## Why one entry Worker

The browser only ever talks to `apps/web`. That Worker serves the Solid assets,
owns authentication and rate limiting, and proxies `/api/chat` to the Python
service through the `CHAT` binding. The Python Worker has no route and no
`workers.dev` hostname, so it cannot be called directly.

The gateway ⇄ Python seam is plain HTTP with JSON and SSE, not RPC. That keeps
the boundary language-agnostic: a future Rust, JS, or Python service can replace
either side without changing the contract.

## Authentication with Cloudflare Access

The public gateway is protected by a Worker-level Cloudflare Access application.
Access runs at the edge, so it gates the SPA document, its static assets, and
`/api/*` before the Worker is invoked. The Worker also verifies the
`Cf-Access-Jwt-Assertion` header in `src/worker/access.ts` as defense in depth:
it checks the token signature, issuer, audience, and that the signed-in email is
`OWNER_EMAIL`. The guard fails closed, so a deployment without the Access vars
returns `500 access_not_configured` instead of becoming public.

Verification uses Hono's official `jwk` middleware from `hono/jwk`, backed by
`hono/jwt`: it handles the RS256 JWKS lookup, `kid` matching, `iss`/`aud`, and
the time claims. (`jwt` alone expects a static secret/public key, which does not
fit Access's rotating JWKS.) `jwk` reads a Bearer `Authorization` header, while
Access forwards the raw JWT in `Cf-Access-Jwt-Assertion`, so `access.ts` maps the
header before delegating to `jwk` and caches the JWKS fetch through the Workers
cache. Keep JWT verification in that module rather than hand-rolling it.

Access is an account-level resource, not part of `wrangler.jsonc`. Configure it
once per deployment as described in
[Deploy → Configure Cloudflare Access](deploy.md#configure-cloudflare-access).

The guard needs no local configuration: Vite development builds bypass it because
Cloudflare Access is not in front of `localhost`. The bypass is selected with
`import.meta.env.DEV`, so production builds always enforce it. Unit tests cover
both the bypass and the production paths.

For scripts and `curl`, the current guard is owner-email only, so it rejects
Access service tokens. If you later need machine access, add a Service Auth
policy and extend `access.ts` to accept the service-token `common_name` claim.
The Python service needs none of this: it has no route or `workers.dev` hostname
and is reachable only through the `CHAT` binding.

## Unsafe request guards

JSON routes that accept a body share the guards in `src/worker/request-guards.ts`.
Before a handler buffers the body:

- Hono's `csrf` middleware rejects unsafe form-like requests whose
  `Origin`/`Sec-Fetch-Site` metadata says they come from another site. It checks
  only form-sendable content types and intentionally skips `application/json`,
  so each JSON router also applies the shared fetch-metadata guard, including to
  a bodyless `DELETE`.
- The body must be `application/json`; anything else returns
  `415 unsupported_media_type`.
- Hono's `bodyLimit` caps the raw body before the handler reads it: 256 KiB for
  `POST /api/chat` (`413 chat_request_too_large`) and 512 KiB for route-plan
  writes (`413 route_request_too_large`). A saved route carries both its stops
  and the routed line, so the limit is larger than a points-only body needs.
- The feature contract validates the parsed body and returns `400` with a stable
  error code. The chat schema caps a conversation at 50 messages and 4,000
  characters per message (`400 invalid_chat_request`); the Pydantic models in
  the Python service mirror the same bounds.

## Start mode

The app uses the Solid Vite plugin's start mode (`solid({ start: true })`):
there is no `index.html` and no `render()` call. The plugin finds the
conventional `src/App.tsx` (root component) and `src/Document.tsx` (HTML
shell), then generates the document and the client entry around them. Views,
styles, integrations, and their stories live under `src/features/*/client/` and
`src/integrations/`.

`ssr` stays off, so the build is a static `dist/client` shell mounted by the
generated client entry — the Worker keeps serving it as assets. Setting
`ssr: true` switches the same `App` and `Document` to streaming SSR, which
would mean serving Solid's handler from the Worker instead.

## Map pane

The right-hand pane is a MapLibre GL JS map. It renders OpenFreeMap vector tiles
(the Liberty style) with a Mapterhorn hillshade, and draws the marked hiking
routes for the current viewport. `maplibre-gl` is imported lazily in
`onSettled`, so the first chat render does not pay for the map bundle.

Trails are loaded per slippy-map tile. When the map settles after a pan or zoom,
`apps/web/src/features/map/client/data/trails.ts` asks the gateway through the typed Hono
client for each missing tile, deduplicates in-flight requests, and keeps a
bounded union of the visited tiles in the GeoJSON source. A tile response is
cached in IndexedDB for seven days, so panning back does not issue another
request.

Trails are drawn as coloured dashed lines in the style of a paper map, over a
light casing so the gaps stay legible against the basemap. The lines themselves
are decorative: they carry no hover highlight or click popup, so routes are
built from place markers, trail start/end markers, and arbitrary map points.

The start/end markers are derived from the merged route geometry. Because every
tile response is clipped, `trail-endpoints.ts` counts line endpoints: pieces
that share a tile cut become interior nodes, and only open ends inside the
current viewport get a marker. These markers stay interactive: hovering enlarges
them and clicking opens a popup that can add the point to the route.

When two relations reuse the same OSM way, `data/trails.ts` splits each route at
the shared run and gives it a lane offset. Routes are ordered by their stable
key, and direction is measured against the group's reference route, so reversed
copies land on opposite sides and winding paths do not flip lanes mid-run. The
lanes therefore sit side by side instead of painting over one another.

Peaks, passes, viewpoints, and mountain huts come from the same OpenFreeMap
vector tiles. The `mountain_peak` and `poi` source layers are already in the
basemap style, so `trail-map-places.tsx` adds marker and label layers over them
and binds hover highlighting and click popups. Peak and pass labels include the
`ele` elevation when the tile carries it. The map legend keys the dashed route
markings together with the peak, pass, volcano, viewpoint, hut, and trail
start/end markers. This needs no extra request or cache; the trade-off is that
only features the tile schema ships at the current zoom are available.

The gateway exposes `GET /api/trails?bbox=west,south,east,north`. It validates
and caps the box, then asks the Waymarked Trails hiking API for the routes
touching it (`list/by_area` for names and network levels, `list/segments` for
the clipped geometry, both in EPSG:3857 metres), converts the result to the
map's GeoJSON shape, and stores the response through Hono's cache middleware in
the Worker's edge cache for 24 hours. Requests therefore stay same-origin for
the browser; the upstream is never called directly. Set the `TRAILS_API_URL`
variable in `apps/web/wrangler.jsonc` to a self-hosted Waymarked Trails API for
production; the public instance is a community service with rate limits and no
uptime guarantee.

`apps/web/src/features/map/client/data/trails-demo.geojson` is now only a fixture for the
Storybook and Playwright mocks. It is a small `route=hiking` extract around the
Polish Tatras; its README records the source and ODbL license. The production
layer can replace the trail proxy with a regional PMTiles archive built from
the same Geofabrik extract that feeds the router, so the drawn and routed
geometries stay identical.

## Route planning

Routes are not drawn as straight lines between the selected stops. The planner
posts the ordered waypoints to `POST /api/route-plans/preview`; the gateway
proxies a BRouter-compatible hiking router (`ROUTING_API_URL`, profile
`ROUTING_PROFILE`, default `hiking-mountain`), which follows OSM paths, tracks,
forest roads, and roads. The handler normalizes the answer into a simplified
`[longitude, latitude, elevation]` line with the router's `track-length` and
`filtered ascend`, derives the descent from the elevation difference, and
returns the result through the feature contract. Point order is unchanged: the
router snaps every leg to the network, then the map draws the routed line
instead of the straight preview.

The routed line and its distance and elevation totals are stored in the
route's `geometry` column, so the library and the chat context draw the same
line without re-routing. Routes saved before routing existed have no geometry;
opening one in the planner asks for a line, and the map falls back to straight
lines until an answer arrives. The summary panel shows distance, ascent, and
descent, and charts the elevation profile from the returned positions.

BRouter's GeoJSON answer also includes a `messages` table with one row per OSM
way segment and its raw `WayTags`. The gateway folds those segments into broad
terrain sections (asphalt, other paved surfaces, natural terrain, unknown) and
stores them on the geometry as distance ranges. The summary panel draws them as
a coloured line under the elevation chart, with a share legend and a hover
tooltip naming the terrain at the chart pointer. Routes saved before terrain
sections existed parse with an empty list and show the elevation chart alone.

The public BRouter instance is a community service with no uptime guarantee;
point `ROUTING_API_URL` at a self-hosted instance for production. Routing
failures degrade to the straight-line preview with a visible note instead of
blocking the planner or a save.

## Adding another JS worker

1. Create `services/<name>/` with its own `package.json` and `wrangler.jsonc`.
   pnpm picks it up automatically through the `services/*` workspace glob.
2. Deploy it on its own. Each Worker is a separate deployment.
3. Add a service binding to `apps/web/wrangler.jsonc`:

   ```jsonc
   "services": [
     { "binding": "CHAT", "service": "chat-python" },
     { "binding": "SEARCH", "service": "search-js" }
   ]
   ```

4. Add a router under the owning feature slice in `apps/web/src/features/*/worker`,
   mount it with `app.route()` in `apps/web/src/worker/index.ts`, and add its
   request/response schemas to `packages/contracts`.

Keep services single-purpose. If a feature needs durable state or background
work, put that in its own Worker (Durable Object, Queue consumer, Workflow) and
call it through a binding or queue rather than growing the gateway.

## Python Worker constraints

Python Workers run CPython through Pyodide inside a V8 isolate. That means:

- Pure-Python, PyEmscripten-wheel, and Pyodide-bundled packages work. Packages
  with arbitrary native extensions may not.
- Memory and CPU limits are the Workers limits, and Pyodide itself takes a slice
  of memory. Keep model calls and retrieval on Cloudflare services (Workers AI,
  Vectorize, AI Search) rather than pulling heavy ML libraries into the Worker.
- Package installation and bundling go through `pywrangler`, not plain
  `wrangler`.
- If a dependency truly cannot run in Pyodide, keep the `CHAT` boundary and move
  the implementation to a Container or an external service. The rest of the app
  does not change.

The service's internal design — the agent loop, the model call, and the
transit-data pipeline that feeds it — is defined in
[Python chat service architecture](python-chat-architecture.md).
