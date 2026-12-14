import type {
  CreateRouteInput,
  RouteFolder,
  RouteFolderInput,
  RouteGeometry,
  RoutePlan,
  RoutePlansResponse,
  UpdateRouteInput,
} from "~/features/route-planner/worker/contract";
import {
  parseRouteFolderResponse,
  parseRoutePlanResponse,
  parseRoutePlansResponse,
  parseRoutePreviewResponse,
  parseRoutesResponse,
} from "~/features/route-planner/worker/contract";
import type { HonoClient } from "~/integrations/hono-client/create-client";

/** A stable, user-facing failure code shared by the client and the router. */
export type RoutePlannerErrorCode =
  | "invalid_response"
  | "request_failed"
  | "invalid_route"
  | "invalid_route_preview"
  | "route_not_found"
  | "unknown_folder"
  | "invalid_folder"
  | "folder_not_found"
  | "folder_name_taken"
  | "route_storage_failed"
  | "routing_unavailable";

/**
 * A route-plans request that failed before the caller could use its payload.
 * The code comes from the gateway's `{ error }` body when it sends one, so the
 * UI can translate it instead of showing a raw HTTP status.
 */
export class RoutePlannerApiError extends Error {
  public readonly code: RoutePlannerErrorCode;
  public readonly status: number | null;

  public constructor(code: RoutePlannerErrorCode, message: string, status: number | null = null) {
    super(message);
    this.name = "RoutePlannerApiError";
    this.code = code;
    this.status = status;
  }
}

const isErrorCode = (value: unknown): value is RoutePlannerErrorCode =>
  typeof value === "string" &&
  [
    "invalid_response",
    "request_failed",
    "invalid_route",
    "invalid_route_preview",
    "route_not_found",
    "unknown_folder",
    "invalid_folder",
    "folder_not_found",
    "folder_name_taken",
    "route_storage_failed",
    "routing_unavailable",
  ].includes(value);

/** The response surface these calls need, without Hono's extra runtime fields. */
type RouteResponse = {
  readonly ok: boolean;
  readonly status: number;
  json: () => Promise<unknown>;
};

/** Reads the gateway's stable error code without assuming a JSON body. */
const readErrorCode = async (response: RouteResponse): Promise<RoutePlannerErrorCode> => {
  try {
    const body: unknown = await response.json();

    if (body && typeof body === "object" && "error" in body && isErrorCode(body.error)) {
      return body.error;
    }
  } catch {
    // A proxy or an offline Worker can return HTML or an empty body.
  }

  return "request_failed";
};

const ensureOk = async (response: RouteResponse): Promise<void> => {
  if (response.ok) {
    return;
  }

  throw new RoutePlannerApiError(
    await readErrorCode(response),
    `Route request failed (${response.status}).`,
    response.status,
  );
};

/** Rejects a payload that drifted from `worker/contract.ts` instead of rendering it. */
const parseResponse = <T>(value: T | null): T => {
  if (value === null) {
    throw new RoutePlannerApiError(
      "invalid_response",
      "Route response did not match the gateway contract.",
    );
  }

  return value;
};

const parseJson = async <T>(
  response: RouteResponse,
  parse: (input: unknown) => T | null,
): Promise<T> => parseResponse(parse(await response.json()));

/** The route-plans operations the workspace and its stories call. */
export type RoutePlannerClient = {
  list: () => Promise<RoutePlansResponse>;
  route: (waypoints: readonly [number, number][]) => Promise<RouteGeometry>;
  create: (input: CreateRouteInput) => Promise<RoutePlan>;
  update: (routeId: string, input: UpdateRouteInput) => Promise<RoutePlan>;
  remove: (routeId: string) => Promise<void>;
  createFolder: (input: RouteFolderInput) => Promise<RouteFolder>;
  updateFolder: (folderId: string, input: RouteFolderInput) => Promise<RouteFolder>;
  removeFolder: (folderId: string) => Promise<void>;
  setFolderVisibility: (folderId: string, visible: boolean) => Promise<RoutePlan[]>;
};

/**
 * Builds typed calls for `/api/route-plans`. Every response is validated with
 * the same contract module the handlers use, and every failure becomes a
 * {@link RoutePlannerApiError} with a stable code.
 */
export const createRoutePlannerClient = (client: HonoClient): RoutePlannerClient => {
  const routes = client.api["route-plans"];

  return {
    list: async () => {
      const response = await routes.$get();
      await ensureOk(response);
      return parseJson(response, parseRoutePlansResponse);
    },

    route: async (waypoints) => {
      const response = await routes.preview.$post({
        json: { waypoints: waypoints.map(([longitude, latitude]) => [longitude, latitude]) },
      });
      await ensureOk(response);
      return (await parseJson(response, parseRoutePreviewResponse)).route;
    },

    create: async (input) => {
      const response = await routes.$post({ json: input });
      await ensureOk(response);
      return (await parseJson(response, parseRoutePlanResponse)).route;
    },

    update: async (routeId, input) => {
      const request = { param: { routeId }, json: input };
      const response = await routes[":routeId"].$patch(request);
      await ensureOk(response);
      return (await parseJson(response, parseRoutePlanResponse)).route;
    },

    remove: async (routeId) => {
      const response = await routes[":routeId"].$delete({ param: { routeId } });
      await ensureOk(response);
    },

    createFolder: async (input) => {
      const response = await routes.folders.$post({ json: input });
      await ensureOk(response);
      return (await parseJson(response, parseRouteFolderResponse)).folder;
    },

    updateFolder: async (folderId, input) => {
      const request = { param: { folderId }, json: input };
      const response = await routes.folders[":folderId"].$patch(request);
      await ensureOk(response);
      return (await parseJson(response, parseRouteFolderResponse)).folder;
    },

    removeFolder: async (folderId) => {
      const response = await routes.folders[":folderId"].$delete({ param: { folderId } });
      await ensureOk(response);
    },

    setFolderVisibility: async (folderId, visible) => {
      const request = { param: { folderId }, json: { visible } };
      const response = await routes.folders[":folderId"].visibility.$patch(request);
      await ensureOk(response);
      return (await parseJson(response, parseRoutesResponse)).routes;
    },
  };
};
