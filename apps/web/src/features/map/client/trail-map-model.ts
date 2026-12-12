import type { ExpressionSpecification } from "maplibre-gl";

import type { useI18n } from "~/integrations/i18n";

export const STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";
export const TERRAIN_URL = "https://tiles.mapterhorn.com/tilejson.json";
export const INITIAL_CENTER: [number, number] = [19.885, 49.265];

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
