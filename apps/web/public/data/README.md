# Demo trail data

`trails-demo.geojson` is a one-off extract used by the client-side map demo. It is
not the production layer.

- **Source:** OpenStreetMap, `route=hiking` relations.
- **Extract:** OSM API 0.6 `map` endpoint for bbox `19.850,49.250,19.920,49.280`
  (Polish Tatras around Zakopane), fetched 2026-12-10.
- **Shape:** one `Feature` per relation, geometry as `MultiLineString`, with
  `name`, `colour`, `network`, `osmcSymbol`, and `distanceKm` properties.
- **License:** data © OpenStreetMap contributors, ODbL 1.0.

The production pipeline should replace this file with a regional PMTiles archive
built from the same Geofabrik extracts that feed the router, so the drawn trail
and the routed trail stay identical.
