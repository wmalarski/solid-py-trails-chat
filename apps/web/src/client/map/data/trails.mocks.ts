import { delay, http, HttpResponse, passthrough, type AnyHandler } from "msw";

import trailsGeoJson from "../../../../public/data/trails-demo.geojson?raw";
import { TRAILS_URL } from "./trails";

/**
 * MSW handlers for the demo trail collection that `TrailMap` fetches.
 *
 * The real app serves the file from `public/data`; importing it as raw text
 * keeps the stories on the same checked-in extract without adding a second
 * copy under `apps/storybook/public`. Override the handler to preview the
 * loading, error, and empty states that the component handles internally.
 */
const TRAILS_ENDPOINT = `*${TRAILS_URL}`;

const geojsonResponse = (body: string) =>
  new HttpResponse(body, {
    headers: { "content-type": "application/geo+json" },
  });

/** Serves the checked-in demo extract. */
const trailDataHandler = () => http.get(TRAILS_ENDPOINT, () => geojsonResponse(trailsGeoJson));

/** Resolves to an empty collection so the map is ready without any routes. */
export const trailEmptyHandler = () =>
  http.get(TRAILS_ENDPOINT, () =>
    geojsonResponse(JSON.stringify({ type: "FeatureCollection", features: [] })),
  );

/** Fails the request, which drives `TrailMap` into its error state. */
export const trailErrorHandler = (status = 500) =>
  http.get(
    TRAILS_ENDPOINT,
    () => new HttpResponse(`Trail data request failed (${status}).`, { status }),
  );

/**
 * Holds the response open so the loading overlay stays visible. `TrailMap`'s
 * 15-second request timeout eventually switches it to the error state.
 */
export const trailLoadingHandler = () =>
  http.get(TRAILS_ENDPOINT, async () => {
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
