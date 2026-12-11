/** Public Overpass instance; the Worker both proxies and edge-caches its answers. */
const DEFAULT_OVERPASS_ENDPOINT = "https://overpass-api.de/api/interpreter";

/** Overpass allows a long-running query; keep our own cap below its `[timeout:]`. */
const OVERPASS_TIMEOUT_MS = 25_000;

export type OverpassPoint = { lat: number; lon: number };

type OverpassElement = {
  type: "relation" | "way";
  id: number;
  tags?: Record<string, string>;
  geometry?: OverpassPoint[];
  members?: Array<{
    type: string;
    role?: string;
    geometry?: OverpassPoint[];
  }>;
};

export type OverpassResponse = {
  elements?: OverpassElement[];
  remark?: string;
  error?: string;
};

/** Fetches and parses one Overpass query. Throws on a failed request. */
export const fetchOverpass = async (
  query: string,
  endpoint = DEFAULT_OVERPASS_ENDPOINT,
): Promise<OverpassResponse> => {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "application/x-www-form-urlencoded",
      "user-agent": "trails-chat/0.1 (OSM hiking map demo)",
    },
    body: `data=${encodeURIComponent(query)}`,
    signal: AbortSignal.timeout(OVERPASS_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`Overpass request failed (${response.status}).`);
  }

  const contentType = response.headers.get("content-type") ?? "";

  // Cached/proxied Overpass errors can arrive as an HTML page with status 200.
  if (!contentType.includes("json")) {
    throw new Error(`Overpass returned an unexpected ${contentType || "empty"} response.`);
  }

  const payload = (await response.json()) as OverpassResponse;

  if (payload.error) {
    throw new Error(`Overpass returned an error: ${payload.error}`);
  }

  if (!Array.isArray(payload.elements)) {
    throw new Error("Overpass response did not include an elements array.");
  }

  return payload;
};
