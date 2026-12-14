/**
 * BRouter hiking router. The Worker proxies this community service so the
 * browser stays same-origin; `ROUTING_API_URL` can point at a self-hosted
 * BRouter instance or another deployment of the same HTTP API.
 *
 * The GeoJSON answer carries one LineString whose positions are
 * `[longitude, latitude, elevation]`, while `track-length` and
 * `filtered ascend` live in the feature properties as metre strings. Its
 * `messages` table also carries one row per OSM way segment with the segment's
 * length and raw OSM `WayTags`, which is how the route surface line knows which
 * parts of the line are asphalt, paved, or natural terrain.
 */

const DEFAULT_ROUTING_ENDPOINT = "https://brouter.de/brouter";
const DEFAULT_ROUTING_PROFILE = "hiking-mountain";
const ROUTING_TIMEOUT_MS = 20_000;

/** A stop to connect, in `[longitude, latitude]` degree order. */
type RouteWaypoint = [number, number];

/** One OSM way segment from BRouter's `messages` table. */
type BrouterWaySegment = {
  /** The segment's length in metres; message distances sum to `track-length`. */
  lengthMeters: number;
  /** Raw OSM tags, e.g. `highway=path surface=fine_gravel`. */
  wayTags: string;
};

/** One routed line and the router's own measurements. */
export type BrouterRoute = {
  coordinates: [number, number, number | null][];
  /** `track-length`, in metres, when the router reported it. */
  distanceMeters: number | null;
  /** `filtered ascend`, in metres, when the router reported it. */
  ascentMeters: number | null;
  /** Way segments in travel order, when the answer includes its messages table. */
  segments?: BrouterWaySegment[];
};

export type BrouterRouteOptions = {
  waypoints: readonly RouteWaypoint[];
  endpoint?: string;
  profile?: string;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

/** BRouter reports numeric properties as strings, e.g. `"6421"`. */
const readMeterProperty = (properties: Record<string, unknown>, key: string): number | null => {
  const value = properties[key];

  if (typeof value !== "number" && typeof value !== "string") {
    return null;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
};

const isDegrees = (value: unknown, limit: number): value is number =>
  typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= limit;

const readPosition = (value: unknown): [number, number, number | null] | null => {
  if (!Array.isArray(value) || value.length < 2) {
    return null;
  }

  const longitude: unknown = value[0];
  const latitude: unknown = value[1];
  const elevation: unknown = value[2];

  if (!isDegrees(longitude, 180) || !isDegrees(latitude, 90)) {
    return null;
  }

  return [
    longitude,
    latitude,
    typeof elevation === "number" && Number.isFinite(elevation) ? elevation : null,
  ];
};

const readMessageDistance = (value: unknown): number | null => {
  if (typeof value !== "number" && typeof value !== "string") {
    return null;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
};

/**
 * Reads BRouter's `messages` table into ordered way segments. The first row is
 * a header naming the columns; column positions are looked up by name so a
 * router version that adds a column still parses.
 */
const readWaySegments = (properties: Record<string, unknown>): BrouterWaySegment[] => {
  const messages = properties.messages;

  if (!Array.isArray(messages) || messages.length < 2) {
    return [];
  }

  const header: unknown = messages[0];

  if (!Array.isArray(header)) {
    return [];
  }

  const distanceIndex = header.indexOf("Distance");
  const wayTagsIndex = header.indexOf("WayTags");

  if (distanceIndex === -1 || wayTagsIndex === -1) {
    return [];
  }

  const segments: BrouterWaySegment[] = [];

  for (const rawRow of messages.slice(1)) {
    if (!Array.isArray(rawRow)) {
      continue;
    }

    const lengthMeters = readMessageDistance(rawRow[distanceIndex]);
    const wayTags: unknown = rawRow[wayTagsIndex];

    if (lengthMeters === null || lengthMeters === 0 || typeof wayTags !== "string") {
      continue;
    }

    segments.push({ lengthMeters, wayTags });
  }

  return segments;
};

/** Reads the single LineString feature BRouter returns, rejecting anything else. */
export const readBrouterRoute = (payload: unknown): BrouterRoute | null => {
  if (!isRecord(payload) || !Array.isArray(payload.features)) {
    return null;
  }

  const feature: unknown = (payload.features as unknown[])[0];

  if (!isRecord(feature) || !isRecord(feature.geometry)) {
    return null;
  }

  const { geometry } = feature;
  const rawCoordinates = geometry.coordinates;

  if (geometry.type !== "LineString" || !Array.isArray(rawCoordinates)) {
    return null;
  }

  const coordinates: [number, number, number | null][] = [];

  for (const rawPosition of rawCoordinates) {
    const position = readPosition(rawPosition);

    if (position) {
      coordinates.push(position);
    }
  }

  if (coordinates.length < 2) {
    return null;
  }

  const properties = isRecord(feature.properties) ? feature.properties : {};
  const segments = readWaySegments(properties);

  return {
    coordinates,
    distanceMeters: readMeterProperty(properties, "track-length"),
    ascentMeters: readMeterProperty(properties, "filtered ascend"),
    ...(segments.length > 0 ? { segments } : {}),
  };
};

/** Asks BRouter for a line through the waypoints. Throws on a failed request. */
export const fetchBrouterRoute = async ({
  waypoints,
  endpoint = DEFAULT_ROUTING_ENDPOINT,
  profile = DEFAULT_ROUTING_PROFILE,
}: BrouterRouteOptions): Promise<BrouterRoute> => {
  const url = new URL(endpoint);
  url.searchParams.set(
    "lonlats",
    waypoints
      .map(([longitude, latitude]) => `${longitude.toFixed(5)},${latitude.toFixed(5)}`)
      .join("|"),
  );
  url.searchParams.set("profile", profile);
  url.searchParams.set("alternativeidx", "0");
  url.searchParams.set("format", "geojson");

  const response = await fetch(url, {
    headers: {
      accept: "application/geo+json, application/json",
      "user-agent": "trails-chat/0.1 (OSM hiking map demo)",
    },
    signal: AbortSignal.timeout(ROUTING_TIMEOUT_MS),
  });

  if (!response.ok) {
    const detail = (await response.text()).slice(0, 200).trim();
    throw new Error(`Routing request failed (${response.status})${detail ? `: ${detail}` : "."}`);
  }

  const contentType = response.headers.get("content-type") ?? "";

  if (!contentType.includes("json")) {
    throw new Error(`Routing service returned an unexpected ${contentType || "empty"} response.`);
  }

  const route = readBrouterRoute(await response.json());

  if (!route) {
    throw new Error("Routing response did not include a routable LineString.");
  }

  return route;
};
