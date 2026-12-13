import {
  INITIAL_CENTER,
  INITIAL_ZOOM,
  MAX_ZOOM,
  MIN_ZOOM,
} from "~/features/map/client/maplibre/trail-map-model";

/**
 * The map viewport is shareable: `lat`, `lng`, and `zoom` live in the page's
 * search params. Parsing and writing stay pure so they can be tested without a
 * DOM, and so the only impure part is the history call in `createTrailMapUrl`.
 */
const MAP_VIEW_PARAMS = {
  latitude: "lat",
  longitude: "lng",
  zoom: "zoom",
} as const;

type MapView = {
  /** Longitude/latitude, the order MapLibre takes for a center. */
  center: [number, number];
  zoom: number;
};

const COORDINATE_DECIMALS = 5;
const ZOOM_DECIMALS = 2;

const roundTo = (value: number, decimals: number) => {
  const factor = 10 ** decimals;

  return Math.round(value * factor) / factor;
};

const parseNumber = (value: string | null): number | null => {
  if (value === null || value.trim() === "") {
    return null;
  }

  const parsed = Number(value);

  return Number.isFinite(parsed) ? parsed : null;
};

const isLatitude = (value: number) => value >= -90 && value <= 90;
const isLongitude = (value: number) => value >= -180 && value <= 180;
const isZoom = (value: number) => value >= MIN_ZOOM && value <= MAX_ZOOM;

/**
 * Reads a viewport from a search string, falling back to the default view when
 * a value is missing, unparsable, or out of range. Position needs both
 * coordinates; the zoom is independent.
 */
export const parseMapView = (search: string): MapView => {
  const params = new URLSearchParams(search);
  const latitude = parseNumber(params.get(MAP_VIEW_PARAMS.latitude));
  const longitude = parseNumber(params.get(MAP_VIEW_PARAMS.longitude));
  const zoom = parseNumber(params.get(MAP_VIEW_PARAMS.zoom));
  const hasCenter =
    latitude !== null && longitude !== null && isLatitude(latitude) && isLongitude(longitude);

  return {
    center: hasCenter ? [longitude, latitude] : [...INITIAL_CENTER],
    zoom: zoom !== null && isZoom(zoom) ? zoom : INITIAL_ZOOM,
  };
};

/** Copies a URL, sets the viewport params, and leaves every other param alone. */
export const withMapView = (url: URL, view: MapView): URL => {
  const next = new URL(url);
  const [longitude, latitude] = view.center;

  next.searchParams.set(MAP_VIEW_PARAMS.latitude, String(roundTo(latitude, COORDINATE_DECIMALS)));
  next.searchParams.set(MAP_VIEW_PARAMS.longitude, String(roundTo(longitude, COORDINATE_DECIMALS)));
  next.searchParams.set(MAP_VIEW_PARAMS.zoom, String(roundTo(view.zoom, ZOOM_DECIMALS)));

  return next;
};
