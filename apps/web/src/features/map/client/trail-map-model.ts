import type { ExpressionSpecification, MapGeoJSONFeature } from "maplibre-gl";

import type { useI18n } from "~/integrations/i18n";

export const STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";
export const TERRAIN_URL = "https://tiles.mapterhorn.com/tilejson.json";
export const INITIAL_CENTER: [number, number] = [19.885, 49.265];
export const INITIAL_ZOOM = 12.2;

/** MapLibre's default bounds; out-of-range URL values fall back to the defaults. */
export const MIN_ZOOM = 0;
export const MAX_ZOOM = 22;

export type MapStatus = "loading" | "ready" | "error";
export type TrailLoadStatus = "idle" | "loading" | "ready" | "error";

export const ROUTE_COLOURS = ["red", "blue", "green", "yellow", "black"] as const;

export type RouteColour = (typeof ROUTE_COLOURS)[number];

export const ROUTE_COLOUR_EXPRESSION: ExpressionSpecification = [
  "match",
  ["get", "colour"],
  "red",
  "#ef4444",
  "blue",
  "#3b82f6",
  "green",
  "#22c55e",
  "yellow",
  "#facc15",
  "black",
  "#0f172a",
  "#c084fc",
];

export const LEGEND_SWATCHES: Record<RouteColour, string> = {
  red: "bg-red-500",
  blue: "bg-blue-500",
  green: "bg-green-500",
  yellow: "bg-yellow-400",
  black: "bg-slate-900 ring-1 ring-slate-400",
};

export const isRouteColour = (value: string | null | undefined): value is RouteColour =>
  value !== null && value !== undefined && (ROUTE_COLOURS as readonly string[]).includes(value);

type Translate = ReturnType<typeof useI18n>["t"];

const LEGEND_LABELS = {
  red: "map.legend.red",
  blue: "map.legend.blue",
  green: "map.legend.green",
  yellow: "map.legend.yellow",
  black: "map.legend.black",
} as const satisfies Record<RouteColour, string>;

export const legendLabel = (t: Translate, colour: RouteColour) => t(LEGEND_LABELS[colour]);

const NETWORK_LABELS = {
  lwn: "map.network.local",
  rwn: "map.network.regional",
  nwn: "map.network.national",
  iwn: "map.network.international",
} as const;

type Network = keyof typeof NETWORK_LABELS;

const isNetwork = (value: string | null | undefined): value is Network =>
  value !== null && value !== undefined && Object.hasOwn(NETWORK_LABELS, value);

export const networkLabel = (t: Translate, network: string | null | undefined) =>
  isNetwork(network) ? t(NETWORK_LABELS[network]) : null;

/**
 * Point features taken from the OpenFreeMap vector tiles. `mountain_peak`
 * carries peaks, volcanoes, and saddles; `poi` carries viewpoints and huts.
 */
export const PEAK_KINDS = ["peak", "volcano", "saddle"] as const;
export const POI_KINDS = ["viewpoint", "alpine_hut", "wilderness_hut"] as const;

type PeakKind = (typeof PEAK_KINDS)[number];
type PoiKind = (typeof POI_KINDS)[number];

export type PlaceKind = PeakKind | PoiKind;

type MarkerStyle = { colour: string; swatch: string };

/**
 * Marker fills and their matching legend swatches. Keep the two values
 * together so the map and the legend cannot drift apart.
 */
export const MARKER_STYLES = {
  peak: { colour: "#15803d", swatch: "bg-[#15803d]" },
  volcano: { colour: "#b91c1c", swatch: "bg-[#b91c1c]" },
  saddle: { colour: "#b45309", swatch: "bg-[#b45309]" },
  viewpoint: { colour: "#2563eb", swatch: "bg-[#2563eb]" },
  alpine_hut: { colour: "#c2410c", swatch: "bg-[#c2410c]" },
  wilderness_hut: { colour: "#9a3412", swatch: "bg-[#9a3412]" },
} as const satisfies Record<PlaceKind, MarkerStyle>;

/** The start/end dot is dark with a light casing, unlike the plain route dot. */
export const TRAIL_ENDPOINT_STYLE = {
  colour: "#0f172a",
  swatch: "bg-slate-900 ring-2 ring-white shadow-[0_0_0_1px_#94a3b8]",
} as const satisfies MarkerStyle;

const PLACE_KIND_LABELS = {
  peak: "map.places.peak",
  volcano: "map.places.volcano",
  saddle: "map.places.saddle",
  viewpoint: "map.places.viewpoint",
  alpine_hut: "map.places.alpineHut",
  wilderness_hut: "map.places.wildernessHut",
} as const satisfies Record<PlaceKind, string>;

export const placeKindLabel = (t: Translate, kind: PlaceKind) => t(PLACE_KIND_LABELS[kind]);

const isKind = <K extends string>(kinds: readonly K[], value: unknown): value is K =>
  typeof value === "string" && (kinds as readonly string[]).includes(value);

/** Classifies a vector-tile feature by its source layer and tags. */
export const placeKindFromFeature = (
  sourceLayer: string | null | undefined,
  properties: Record<string, unknown> | null | undefined,
): PlaceKind | null => {
  if (sourceLayer === "mountain_peak") {
    const value = properties?.class;
    return isKind(PEAK_KINDS, value) ? value : null;
  }

  if (sourceLayer === "poi") {
    const value = properties?.subclass;
    return isKind(POI_KINDS, value) ? value : null;
  }

  return null;
};

const placeText = (value: unknown): string | null =>
  typeof value === "string" && value.trim() !== "" ? value : null;

/** The tile's display name, falling back to the localized English name. */
export const placeName = (properties: Record<string, unknown> | null | undefined): string | null =>
  placeText(properties?.name) ??
  placeText(properties?.["name:en"]) ??
  placeText(properties?.name_int);

/**
 * The rendered feature's own point, falling back to the click location when
 * the feature is a line or its geometry is not a point.
 */
export const featureCoordinate = (
  feature: MapGeoJSONFeature,
  fallback: [number, number],
): [number, number] => {
  const geometry = feature.geometry;

  if (geometry.type === "Point") {
    const [longitude, latitude] = geometry.coordinates;

    if (typeof longitude === "number" && typeof latitude === "number") {
      return [longitude, latitude];
    }
  }

  return fallback;
};

/** Elevation in metres, or `null` when the feature has no usable `ele` tag. */
export const placeElevation = (
  properties: Record<string, unknown> | null | undefined,
): number | null => {
  const value = properties?.ele;

  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }

  if (typeof value === "string") {
    const elevation = Number(value);
    return Number.isFinite(elevation) ? elevation : null;
  }

  return null;
};
