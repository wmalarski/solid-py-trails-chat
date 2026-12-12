import type { AnyHandler } from "msw";
import { delay, http, HttpResponse, passthrough } from "msw";

import { TRAILS_ENDPOINT } from "./trails";
import trailsGeoJson from "./trails-demo.geojson?raw";

/**
 * MSW handlers for the viewport trail endpoint that `TrailMap` fetches.
 *
 * The app asks the gateway for Overpass data per viewport tile. Stories and
 * tests serve the checked-in demo extract instead, so the map exercises the
 * same tile loading path without contacting Overpass. Override the handler to
 * preview the loading, error, and empty states that the component handles.
 */
const TRAILS_PATTERN = `*${TRAILS_ENDPOINT}`;

const geojsonResponse = (body: string) =>
  new HttpResponse(body, {
    headers: { "content-type": "application/geo+json" },
  });

/** Serves the checked-in demo extract for every requested tile. */
const trailDataHandler = () => http.get(TRAILS_PATTERN, () => geojsonResponse(trailsGeoJson));

/** Resolves to an empty collection so the map is ready without any routes. */
export const trailEmptyHandler = () =>
  http.get(TRAILS_PATTERN, () =>
    geojsonResponse(JSON.stringify({ type: "FeatureCollection", features: [] })),
  );

/** Fails the request, which drives the map's non-blocking trail error state. */
export const trailErrorHandler = (status = 500) =>
  http.get(
    TRAILS_PATTERN,
    () => new HttpResponse(`Trail data request failed (${status}).`, { status }),
  );

/**
 * Holds the response open so the trail loading notice stays visible. The
 * client's request timeout eventually rejects each tile.
 */
export const trailLoadingHandler = () =>
  http.get(TRAILS_PATTERN, async () => {
    await delay("infinite");
    return geojsonResponse(trailsGeoJson);
  });

/**
 * Basemap, terrain, and font requests go to their public origins untouched.
 * Passing them through explicitly stops MSW from warning about every tile in
 * the console while a story is open.
 */
const tileHandlers: AnyHandler[] = [
  http.get("https://tiles.openfreemap.org/*", () => passthrough()),
  http.get("https://tiles.mapterhorn.com/*", () => passthrough()),
];

/** The data handler plus the tile passthroughs every map story needs. */
export const trailHandlers = (data: AnyHandler = trailDataHandler()): AnyHandler[] => [
  data,
  ...tileHandlers,
];
