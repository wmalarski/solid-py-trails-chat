import type { ExpressionSpecification } from "maplibre-gl";
import type { useI18n } from "../integrations/i18n";

/** Demo extract committed under `public/data`; replace with the regional PMTiles pipeline. */
export const TRAILS_URL = "/data/trails-demo.geojson";
export const STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";
export const TERRAIN_URL = "https://tiles.mapterhorn.com/tilejson.json";
export const INITIAL_CENTER: [number, number] = [19.885, 49.265];

export type MapStatus = "loading" | "ready" | "error";

type TrailFeature = {
  type: "Feature";
  id: number;
  properties: {
    name?: string | null;
    network?: string | null;
    colour?: string | null;
    osmcSymbol?: string | null;
    distanceKm?: string | null;
  };
  geometry: {
    type: "MultiLineString";
    coordinates: [number, number][][];
  };
};

export type TrailCollection = {
  type: "FeatureCollection";
  features: TrailFeature[];
};

export type TrailBounds = [[number, number], [number, number]];

/** Bounding box of every route, or `null` when the collection has no points. */
export const trailBounds = (data: TrailCollection): TrailBounds | null => {
  let west = Number.POSITIVE_INFINITY;
  let south = Number.POSITIVE_INFINITY;
  let east = Number.NEGATIVE_INFINITY;
  let north = Number.NEGATIVE_INFINITY;

  for (const feature of data.features) {
    for (const line of feature.geometry.coordinates) {
      for (const [lng, lat] of line) {
        west = Math.min(west, lng);
        south = Math.min(south, lat);
        east = Math.max(east, lng);
        north = Math.max(north, lat);
      }
    }
  }

  return west === Number.POSITIVE_INFINITY
    ? null
    : [
        [west, south],
        [east, north],
      ];
};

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
  value != null && (ROUTE_COLOURS as readonly string[]).includes(value);

type Translate = ReturnType<typeof useI18n>["t"];

export const legendLabel = (t: Translate, colour: RouteColour) => {
  switch (colour) {
    case "red":
      return t("map.legend.red");
    case "blue":
      return t("map.legend.blue");
    case "green":
      return t("map.legend.green");
    case "yellow":
      return t("map.legend.yellow");
    case "black":
      return t("map.legend.black");
  }
};

export const networkLabel = (t: Translate, network: string | null | undefined) => {
  switch (network) {
    case "lwn":
      return t("map.network.local");
    case "rwn":
      return t("map.network.regional");
    case "nwn":
      return t("map.network.national");
    case "iwn":
      return t("map.network.international");
    default:
      return null;
  }
};
