# Demo trail fixture

`trails-demo.geojson` backs the map's Storybook and end-to-end mocks. It is not
served to the app at runtime: the map loads `route=hiking` data per viewport
tile from the gateway's Overpass proxy.

- **Source:** OpenStreetMap, `route=hiking` relations.
- **Extract:** OSM API 0.6 `map` endpoint for bbox `19.850,49.250,19.920,49.280`
  (Polish Tatras around Zakopane), fetched 2026-12-10.
- **Shape:** one `Feature` per relation, geometry as `MultiLineString`, with
  `name`, `colour`, `network`, `osmcSymbol`, and `distanceKm` properties.
  The live gateway returns the same property shape with prefixed OSM ids.
- **License:** data © OpenStreetMap contributors, ODbL 1.0.

The production pipeline should replace the Overpass proxy with a regional
PMTiles archive built from the same Geofabrik extracts that feed the router, so
the drawn trail and the routed trail stay identical.
