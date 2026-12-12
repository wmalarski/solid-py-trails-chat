# Python chat service architecture

The Python chat service is the AI half of Trails Chat: it turns a user's
questions and their current map selection (a trail, a mountain, an area) into
concrete hiking-trip advice, including bus and train connections to the start
and end of the trail. This document defines its design: the runtime, the agent
loop, the model call, and the transit-data pipeline that feeds it.

The seam it sits behind — gateway Worker → `CHAT` service binding → private
Python Worker — is defined in [Architecture](architecture.md); the payloads it
speaks are defined in [Wire contract](contracts.md). Everything below stays
inside those invariants: no public route for the Python Worker, the gateway
buffers and validates before forwarding, and both sides validate the wire
contract.

## A request in practice

1. The user picks Babia Góra on the map and asks: "I'm in Kraków on Saturday —
   how do I get to the trailhead, and when is the last bus back?"
2. The browser posts to `/api/chat` with the conversation plus a new `context`
   object describing the selection (trail refs, a bounding box, or a place
   name). The gateway validates, guards, and forwards through the `CHAT`
   binding.
3. The Python agent loop runs the model with tools. It resolves the selection
   to trailheads (`find_place`), finds stops within walking distance
   (`nearby_stops`), checks Saturday's departures (`departures`), and plans the
   journey from Kraków (`plan_journey`).
4. The service streams the answer back as SSE `delta` events — and, once the
   contract grows, structured `connections` events the client renders as
   connection cards instead of prose.

## Stack at a glance

| Concern          | Choice                                                                 |
| ---------------- | ---------------------------------------------------------------------- |
| Runtime          | Python Worker (Pyodide in V8, generally available since 2026-09)       |
| Entry / routing  | `workers` SDK, `pywrangler` for dev and deploy (unchanged)             |
| Model            | Workers AI binding, a catalog model with function calling              |
| Agent            | Hand-written tool-calling loop (`agent.py`)                            |
| Transit storage  | D1 (stops, stop times, trail access) owned by this service             |
| Bulk artifacts   | R2 (raw feed archives, per-trailhead access summaries)                 |
| Planner cache    | KV (journey-plan responses, TTL per time horizon)                      |
| Journey planning | Transitous MOTIS API (cross-border) + odt.org.pl OTP (Poland)          |
| Ingestion        | Off-platform ETL (`services/transit-etl`) on a GitHub Actions schedule |
| Contracts        | `packages/contracts` + Pydantic mirror, unchanged process              |

## Runtime and bindings

Python Workers are GA: CPython 3.14 (compatibility date ≥ 2026-09-08) running
in a V8 isolate, all bindings callable natively from Python, and any
pure-Python or PyEmscripten-wheel package installable through `uv`. Align
`.python-version` (currently 3.13) with the deployed runtime so tests run what
ships, and regenerate types with `uv run pywrangler types` whenever bindings
change.

Add to `services/chat-python/wrangler.jsonc`:

```jsonc
"ai": { "binding": "AI" },
"d1_databases": [{ "binding": "TRANSIT_DB", "database_name": "transit", "database_id": "…" }],
"r2_buckets": [{ "binding": "TRANSIT_BUCKET", "bucket_name": "trails-transit" }],
"kv_namespaces": [{ "binding": "PLANNER_CACHE", "id": "…" }],
"vars": {
  "TRANSITOUS_API_URL": "https://api.transitous.org/api/",
  "OTP_PLANNER_URL": "https://api.odt.org.pl/api/planner/v1",
  "OVERPASS_URL": "https://overpass-api.de/api/interpreter"
}
```

Keep the Worker itself data-light: D1, R2, and the model binding hold the
weight; the isolate stays small within the 128 MB Workers memory limit.

## The agent loop

The service needs one agent loop with a handful of narrow tools — not a
framework. The loop lives in a new `agent.py`; `chat.py` stays the only module
that knows how the model is called, per its docstring.

```python
async def answer(payload: ChatRequest, env):
    messages = system_prompt(payload.context) + payload.messages
    for _ in range(MAX_TOOL_ROUNDS):  # hard bound, e.g. 5
        result = await model.complete(env, messages, tools=TOOLS)
        if result.tool_calls:
            messages.append(result.assistant_message)
            for call in result.tool_calls:
                messages.append(await run_tool(call, env))
            continue
        async for text in result.stream():  # yields ChatDeltaEvent(text)
            yield text
        break
    yield done_event()
```

Guardrails: tool arguments validated with Pydantic before execution; every D1
query has a `LIMIT`; the planner call has a ~10 s timeout; the loop is capped
at a few rounds; failures become `error` events or a plain-language explanation,
never a hang. The SSE stream already flows through the gateway untouched — the
loop just has to keep emitting the `data:` framing from `contracts.py`.

Module layout under `services/chat-python/src`:

```
entry.py        # routing (exists)
chat.py         # orchestration seam (exists)
contracts.py    # Pydantic wire mirror (exists, grows the context object)
model.py        # provider abstraction over env.AI
agent.py        # the tool-calling loop and SSE emission
tools/
  registry.py   # Pydantic tool inputs -> JSON Schema for the model
  places.py     # find_place (Overpass)
  stops.py      # nearby_stops, departures (D1)
  journeys.py   # plan_journey (MOTIS + OTP clients, KV cache)
```

## Model call

Workers AI through the `AI` binding: no key, no egress, streaming. Pick a
catalog model flagged "Function calling" — `@cf/zai-org/glm-4.7-flash` is a
sensible default (fast, multilingual, 131k context, function calling, zero data
retention, cheap); `@cf/qwen/qwen3.8-27b` or `@cf/moonshot-ai/kimi-k2.6` are
stronger paid-plan options. Re-check the catalog when implementing; the model
id belongs in `model.py` and nowhere else.

If tool-calling quality becomes the bottleneck, switching to an external model
(Anthropic, OpenAI) through AI Gateway is a contained change inside `model.py`:
HTTP clients (`requests`, `httpx`, the `openai` SDK) route through JS `fetch` in
Pyodide, so external providers work from Python Workers without sockets.

## Tools

| Tool           | Input                      | Backing                                         |
| -------------- | -------------------------- | ----------------------------------------------- |
| `find_place`   | place or peak name         | Overpass (`OVERPASS_URL`), response cached      |
| `nearby_stops` | lat/lon or trailhead id    | D1 `stops` + precomputed `trail_access`         |
| `departures`   | stop id, date, time window | D1 `stop_times` + `services_dates`              |
| `plan_journey` | from, to, date, time       | Transitous MOTIS, odt.org.pl fallback, KV cache |

`find_place` runs server-side in the Worker, so it may call Overpass directly
with a descriptive `User-Agent`; the browser-side rule (no raw `fetch` to the
gateway) is unaffected. `plan_journey` returns structured legs (route, stops,
times, operator) that the model summarizes — and that later flow to the client
as `connections` events unchanged.

## Wire contract growth

Two planned changes, both through the `wire-contract` checklist (Valibot,
JSON Schema, Pydantic, fixtures, feature framing):

1. **Request context.** `ChatRequest` gains an optional `context`:
   `{ bbox?, place?, trailRefs? }` — small, bounded, validated on both sides.
   This is how the map selection reaches the Python service without smuggling
   it into message text.
2. **Structured events.** A `connections` SSE event carrying validated journey
   objects, so the client renders connection cards instead of parsing prose.
   Optionally a `tool` status event ("Checking timetables…") while tools run.
   Add these when the tools ship, not before.

## Timetable data

Two distinct capabilities, two distinct designs:

- **Stop and departure lookups near trailheads** — served from our own
  filtered GTFS index in D1. Fast, reliable, no third-party in the request
  path.
- **End-to-end journey planning** ("best connection propositions") — served by
  real routing engines over the same feeds. Never reimplement routing in the
  Worker.

### Sources (verified December 2026)

**Poland** — the strongest open-data position:

| Source                           | URL                                     | Notes                                                                                                                                                                                                     |
| -------------------------------- | --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Open Transport Data (odt.org.pl) | `api.odt.org.pl`                        | Free planner (OpenTripPlanner 2.10) over ~31 Polish feeds — Koleje Małopolskie, Koleje Śląskie, PKP PLK, POLREGIO, PKS Rzeszów and more; no key, CORS, 20 plan/min per IP. Also a GTFS/GTFS-RT catalogue. |
| PKP PLK open rail API            | `pdp-api.plk-sa.pl`                     | "Otwarte Dane Kolejowe": all PLK-coordinated passenger trains; free API key.                                                                                                                              |
| PolishTrainsGTFS                 | `gtfs.kasznia.net`                      | Community GTFS + GTFS-RT built from the PLK API (Kuranowski); sanitized rail feeds CC-BY-4.0.                                                                                                             |
| Regional GTFS                    | odt.org.pl catalogue, Mobility Database | Koleje Małopolskie (includes Slovak stops), ZTM GZM extended GTFS, Wrocław, Częstochowa, Białystok, and more.                                                                                             |

**Czechia** — national database with quality caveats, good regional feeds:

| Source                | URL                                                                                | Notes                                                                                                                                  |
| --------------------- | ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| CIS JŘ                | `portal.cisjr.cz/pub`                                                              | The national timetable database (JDF, rail XML, NeTEx). Coverage is complete but data quality is famously rough — validate before use. |
| CZPTT rail GTFS       | `motis.obehy.cz`                                                                   | National rail as clean GTFS, CC0.                                                                                                      |
| PID Prague            | `data.pid.cz/PID_GTFS.zip`                                                         | Official GTFS; **only a 14-day rolling window** — refresh often.                                                                       |
| Regional GTFS         | IDS JMK (Brno, via data.brno.cz), DÚK Ústí, IDOL Liberec, DPMO Ostrava/ODIS, Plzeň | Solid per-region feeds, listed on data.gov.cz (NKOD).                                                                                  |
| Community merged GTFS | `github.com/tangero/jizdni-rady-czech-republic`                                    | CIS-derived national GTFS snapshot: 241 operators, ~5.2M stop_times, 42 MB merged zip. Convenient single-file ingestion.               |

**Slovakia** — good rail, fragmented buses, no national open API:

| Source                     | URL                                                            | Notes                                                                                                         |
| -------------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| ŽSR national rail GTFS     | `zsr.sk/files/pre-cestujucich/cestovny-poriadok/gtfs/gtfs.zip` | All passenger trains, CC0; includes cross-border CZ/PL stops.                                                 |
| DPB Bratislava             | ArcGIS item `aba12fd2cbac4843bc7406151bc66106`                 | Official GTFS, CC BY 4.0, frequent updates.                                                                   |
| IDS BK (Bratislava region) | `idsbk.sk/system/open-data`                                    | Regional bus GTFS; note Google-Drive hosting ends 2026-12-31, ArcGIS REST from 2027.                          |
| gtfs.sk                    | `gtfs.sk`                                                      | Community catalogue for the long tail (Prešov, Pezinok, Malacky, Topoľčany…).                                 |
| Gap: CP SR                 | `cestovneporiadky.sk`                                          | The national portal has no open bulk API. Intercity bus coverage is the weakest; Transitous fills part of it. |

**Cross-border notes.** Feeds overlap borders (Koleje Małopolskie includes
Slovak stops; ŽSR includes Czech and Polish ones) — the ETL deduplicates stops
into one canonical id, keeping per-feed ids as aliases. All three countries
share CET/CEST, so schedule arithmetic needs no offset juggling; handle GTFS
service days past `24:00:00` normally. Transitous' feed configs
(`feeds/pl.json`, `cz.json`, `sk.json`) and the Mobility Database are the
discovery fallbacks; keep our own registry file (name, region, URL, license,
refresh cadence) inside the ETL package so ingestion is reproducible.

### Pipeline: ingest off-platform, serve from bindings

Nationwide GTFS is big (the merged Czech feed alone is ~5.2M stop_times) and
Workers isolate limits are small — so parsing never happens in the Worker.

`services/transit-etl/` — a plain `uv` Python package (not a Worker), run by a
scheduled GitHub Actions workflow (daily; feeds turn over on national change
dates like 2026-12-13, and PID's 14-day window forces a short cycle anyway):

1. **Fetch** every registry feed.
2. **Validate** with MobilityData's `gtfs-validator`; a failing feed is
   skipped loudly, never silently.
3. **Filter to catchments.** Trailheads come from OSM once (Overpass:
   `route=hiking` relation endpoints, parking, mountain huts within southern
   PL/SK/CZ bounds — the same OSM source the map pane draws from). Buffer each
   trailhead ~5 km and keep only stops, trips, and stop_times touching those
   catchments. This bounds the index to an expected 1–3M `stop_times` rows —
   far under D1's 10 GB ceiling, with an ETL size budget that fails loudly.
4. **Expand calendars** into `services_dates` (one row per active date), so
   departure queries never compute calendar logic at request time.
5. **Emit artifacts.** D1 import files for `stops`, `stop_times`, `trips`,
   `routes`, `services_dates`, `trailheads`, `trail_access`; plus per-trailhead
   access summaries (`TRANSIT_BUCKET` in R2); plus `feeds` metadata rows
   (version, validity window, fetch date).
6. **Load atomically.** Import into shadow tables via
   `wrangler d1 execute --remote --file`, rename-swap, flip the meta row last —
   the Worker never sees a half-loaded dataset. Raw feeds and artifacts go to
   R2 with `wrangler r2 object put`. CI holds the `CLOUDFLARE_API_TOKEN` secret
   with D1 edit and R2 write scopes.

Cron triggers _are_ supported in Python Workers, but they suit freshness
checks and cache warming, not bulk GTFS parsing. Keep heavy lifting in CI.

### Journey planning strategy

1. **Transitous MOTIS 2 API** (`api.transitous.org`) — community-run,
   cross-border PL/CZ/SK routing over the same feeds. Policy: open-source,
   non-commercial, light usage; send a descriptive `User-Agent`, credit
   sources, coordinate with them beyond ~720 plan requests/24 h. Plan
   endpoints are rate-limited to 20 req/min per IP — cache aggressively.
2. **odt.org.pl planner** — free Polish OTP instance, no key, 20 plan/min per
   IP. Prefer it for PL-only queries; Transitous covers the rest and
   cross-border.
3. **Cache** every plan in `PLANNER_CACHE` (KV), keyed by normalized
   from/to/date/time: short TTL for near-term queries, 12–24 h for far-future
   dates.
4. **Degrade gracefully.** Planner down or rate-limited → answer from
   `nearby_stops` + `departures` and say so. A hiking plan rarely needs
   to-the-minute precision.
5. **Scale-out path.** If usage outgrows the community API or the app ever
   goes commercial, self-host MOTIS (Transitous publishes its feed configs and
   processed GTFS downloads at `api.transitous.org/gtfs/*.gtfs.zip`) on a small
   container or VPS. The `plan_journey` tool interface does not change.

**Realtime** is a later phase, not a launch feature: hikers plan days ahead on
static schedules. When it ships, patch only near-term departures with GTFS-RT
where feeds are solid (Polish rail via `gtfs.kasznia.net/rt/*.pb`, PID Prague,
IDS JMK, some Polish cities).

### Licensing and attribution

Per-feed licenses vary (CC0 for CZPTT and ŽSR rail, CC BY 4.0 for DPB
Bratislava, custom terms elsewhere); trailheads are ODbL (OSM). Record each
feed's license in the registry at ingest time, surface attributions in the UI,
and re-check terms before any commercial use — the Transitous API in
particular forbids it.

## D1 schema sketch

```sql
CREATE TABLE feeds (          -- one row per ingested feed version
  feed_id TEXT NOT NULL, version TEXT NOT NULL, license TEXT,
  fetched_at TEXT NOT NULL, valid_from TEXT, valid_to TEXT,
  PRIMARY KEY (feed_id, version)
);
CREATE TABLE stops (
  stop_id TEXT PRIMARY KEY,   -- canonical "<feed>:<stop>"
  feed_id TEXT NOT NULL, name TEXT NOT NULL,
  lat REAL NOT NULL, lon REAL NOT NULL,
  parent_id TEXT, location_type INT
);
CREATE INDEX idx_stops_latlon ON stops (lat, lon);
CREATE TABLE routes (
  route_id TEXT PRIMARY KEY, feed_id TEXT, short_name TEXT, route_type INT
);
CREATE TABLE trips (
  trip_id TEXT PRIMARY KEY, route_id TEXT, service_id TEXT, headsign TEXT
);
CREATE TABLE services_dates ( -- calendar expanded at ETL time
  service_id TEXT NOT NULL, date TEXT NOT NULL,  -- YYYYMMDD
  PRIMARY KEY (service_id, date)
);
CREATE TABLE stop_times (
  stop_id TEXT NOT NULL, trip_id TEXT NOT NULL, stop_sequence INT,
  arrival TEXT NOT NULL, departure TEXT NOT NULL,
  pickup_type INT, drop_off_type INT,
  PRIMARY KEY (stop_id, trip_id, stop_sequence)
);
CREATE TABLE trailheads (
  trailhead_id TEXT PRIMARY KEY, osm_type TEXT, osm_id INT,
  name TEXT, lat REAL, lon REAL
);
CREATE TABLE trail_access (  -- precomputed nearest stops per trailhead
  trailhead_id TEXT NOT NULL, stop_id TEXT NOT NULL, distance_m INT,
  PRIMARY KEY (trailhead_id, stop_id)
);
```

`nearby_stops` hits `trail_access` when the selection maps to a known
trailhead and falls back to a bounded `lat`/`lon` box scan otherwise;
`departures` is one indexed join of `stop_times`, `trips`, `routes`, and
`services_dates` filtered by stop, date, and time window with a hard `LIMIT`.

## Testing

- **pytest** for the loop and tools, added to the dev group and wired as
  `test:py` beside `check:py` (and registered in `knip.jsonc`). Fake `env`
  bindings: a stub `AI` that scripts tool calls, a stub `TRANSIT_DB` backed by
  a local SQLite file, a stub KV. Fixtures come from
  `packages/contracts/fixtures` so both language stacks test the same payloads.
- **ETL** tests run the filter against a tiny golden GTFS kept in-repo, assert
  the size budget, and never touch the network in CI.
- **Smoke** the deployed shape with `pnpm dev:chat`: `/health`, then one
  scripted `/chat` round.
- Contract changes keep running both suites, per the `wire-contract` checklist.

## Roadmap

| Phase | Delivers                                                                                                                                                                                                       |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0     | Replace the `chat.py` stub with a streaming Workers AI call — `AI` binding, `delta`/`done`/`error` over SSE. No tools, contract unchanged.                                                                     |
| 1     | `services/transit-etl` v1 (rail first: PolishTrainsGTFS, ŽSR, CZPTT; plus Bratislava, Kraków, GZM regional), D1 index and `trail_access`; `nearby_stops` + `departures` tools; `context` in the wire contract. |
| 2     | `plan_journey` via Transitous + odt.org.pl with KV caching; `find_place`; `connections` SSE event and connection cards in the UI.                                                                              |
| 3     | GTFS-RT for near-term departures; conversation persistence (D1) and optional Vectorize trail knowledge; self-hosted MOTIS if usage or licensing requires it.                                                   |

## Open decisions

- **Model**: `@cf/zai-org/glm-4.7-flash` default vs a stronger paid model —
  contained in `model.py`; decide with real tool-calling evaluations.
- **Transitous dependency**: comply-and-coordinate now vs self-host MOTIS from
  day one. Self-hosting is mandatory if the app turns commercial.
- **Context shape**: trail refs vs bbox vs place string — pick once the map
  selection UX is concrete, then freeze it in the wire contract.
- **Structured events**: prose-only answers vs `connections` events.
  Recommended early: structured events avoid teaching the client to parse
  prose later.
