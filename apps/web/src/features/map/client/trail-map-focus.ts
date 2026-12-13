/**
 * The viewport a route needs on the map. Keeping the box and its limits pure
 * means the panels, the map command context, and the fit effect share one
 * definition of "show this route", testable without MapLibre.
 */

/** `[west, south, east, north]`, the box MapLibre fits. */
export type MapFocusBounds = [west: number, south: number, east: number, north: number];

/** A point's `[longitude, latitude]`, matching GeoJSON axis order. */
type MapFocusCoordinates = readonly [number, number];

/** The only part of a route point the map needs to frame a route. */
export type MapFocusPoint = { coordinates: MapFocusCoordinates };

/**
 * Keeps the route clear of the map header at the top, the legend at the
 * bottom, and the navigation control on the right.
 */
export const FOCUS_PADDING = { top: 64, bottom: 64, left: 48, right: 48 } as const;

/** A short or single-point route still lands at a readable neighbourhood zoom. */
export const FOCUS_MAX_ZOOM = 15;

/** How long the map takes to travel to the route, in milliseconds. */
export const FOCUS_DURATION_MS = 700;

/** The box that contains every point, or `null` when there is nothing to fit. */
export const routeFocusBounds = (points: readonly MapFocusPoint[]): MapFocusBounds | null => {
  if (points.length === 0) {
    return null;
  }

  let west = Number.POSITIVE_INFINITY;
  let south = Number.POSITIVE_INFINITY;
  let east = Number.NEGATIVE_INFINITY;
  let north = Number.NEGATIVE_INFINITY;

  for (const {
    coordinates: [longitude, latitude],
  } of points) {
    west = Math.min(west, longitude);
    south = Math.min(south, latitude);
    east = Math.max(east, longitude);
    north = Math.max(north, latitude);
  }

  return [west, south, east, north];
};

/** Converts the box to the nested LngLat pair `map.fitBounds` accepts. */
export const boundsToLngLat = (bounds: MapFocusBounds): [[number, number], [number, number]] => {
  const [west, south, east, north] = bounds;

  return [
    [west, south],
    [east, north],
  ];
};
