import type { Component, ParentProps } from "solid-js";
import {
  action,
  createContext,
  createMemo,
  createOptimistic,
  createSignal,
  createStore,
  refresh as refreshSource,
  useContext,
} from "solid-js";

import type {
  RouteFolder,
  RouteGeometry,
  RoutePlan,
  RoutePlanPoint,
  RoutePlansResponse,
  UpdateRouteInput,
} from "~/features/route-planner/worker/contract";
import { useHonoClientContext } from "~/integrations/hono-client/hono-client-context";

import type { RoutePlannerClient, RoutePlannerErrorCode } from "./route-planner-client";
import { createRoutePlannerClient, RoutePlannerApiError } from "./route-planner-client";
import type { NewRoutePoint, RoutePoint, RoutePointPlacement } from "./route-planner-model";
import {
  addRoutePoint,
  moveRoutePoint,
  removeRoutePoint,
  reverseRoutePoints,
} from "./route-planner-model";

/** The editable copy of a route shown by the planner and mirrored on the map. */
type RouteDraft = {
  id: string | null;
  name: string;
  folderId: string | null;
  points: RoutePoint[];
  /** The routed line through the points, drawn by the map and charted below. */
  geometry: RouteGeometry | null;
  routing: boolean;
  routingError: RoutePlannerErrorCode | null;
  done: boolean;
  visible: boolean;
  dirty: boolean;
};

/** The library metadata collected by the save dialog. */
type RouteDraftDetails = {
  name: string;
  folderId: string | null;
};

/** A stable failure the UI can translate without parsing an Error message. */
type RouteWorkspaceFailure = {
  code: RoutePlannerErrorCode;
  message: string;
};

/** Everything the planner, route library, and map share. */
export type RouteWorkspace = {
  routes: () => RoutePlan[];
  folders: () => RouteFolder[];
  draft: RouteDraft;
  /** Distance along the draft's profile under the chart pointer, or `null`. */
  profileHover: () => number | null;
  setProfileHover: (distanceMeters: number | null) => void;
  saving: () => boolean;
  error: () => RouteWorkspaceFailure | null;
  clearError: () => void;
  refresh: () => Promise<RoutePlansResponse>;
  addPoint: (point: NewRoutePoint, placement?: RoutePointPlacement) => void;
  hasPoint: (key: string) => boolean;
  retryRoute: () => Promise<RouteGeometry | null>;
  removePoint: (id: string) => void;
  movePoint: (from: number, to: number) => void;
  reverse: () => void;
  clearPoints: () => void;
  newDraft: () => void;
  openRoute: (route: RoutePlan) => void;
  saveDraft: (details?: RouteDraftDetails) => Promise<RoutePlan | null>;
  saveAsNew: (details?: RouteDraftDetails) => Promise<RoutePlan | null>;
  deleteRoute: (routeId: string) => Promise<void>;
  setRouteVisibility: (routeId: string, visible: boolean) => Promise<void>;
  setRouteDone: (routeId: string, done: boolean) => Promise<void>;
  moveRouteToFolder: (routeId: string, folderId: string | null) => Promise<void>;
  createFolder: (name: string) => Promise<RouteFolder | null>;
  renameFolder: (folderId: string, name: string) => Promise<void>;
  deleteFolder: (folderId: string) => Promise<void>;
  setFolderVisibility: (folderId: string, visible: boolean) => Promise<void>;
};

const emptyDraft = (): RouteDraft => ({
  id: null,
  name: "",
  folderId: null,
  points: [],
  geometry: null,
  routing: false,
  routingError: null,
  done: false,
  visible: true,
  dirty: false,
});

const toDraftPoints = (points: readonly RoutePlanPoint[]): RoutePoint[] =>
  points.map((point, index) => ({ ...point, id: `route-point-${index + 1}` }));

/** Stable identity of a route's legs; two drafts with the same key route alike. */
const waypointsKey = (waypoints: readonly (readonly [number, number])[]): string =>
  waypoints.map(([longitude, latitude]) => `${longitude},${latitude}`).join("|");

const toWaypoints = (points: readonly RoutePoint[]): [number, number][] =>
  points.map((point) => point.coordinates);

const toRoutePlanPoints = (points: readonly RoutePoint[]): RoutePlanPoint[] =>
  points.map(({ key, name, detail, kind, coordinates }) => ({
    key,
    name,
    detail,
    kind,
    coordinates,
  }));

const toFailure = (error: unknown): RouteWorkspaceFailure => {
  if (error instanceof RoutePlannerApiError) {
    return { code: error.code, message: error.message };
  }

  return {
    code: "request_failed",
    message: error instanceof Error ? error.message : "Route request failed.",
  };
};

const RouteWorkspaceContext = createContext<RouteWorkspace>();

/**
 * Owns the saved route library and the one draft being edited.
 *
 * A single provider keeps the route list, the planner, and the map on the same
 * entities: renaming, deleting, or toggling a saved route elsewhere is visible
 * in every view, and the draft always points at the saved row it came from.
 * Data loading is an async memo, so the tree suspends under `<Loading>` and a
 * failed request reaches `<Errored>`; mutations are Solid actions that refresh
 * that source after the server accepts them.
 */
export const RouteWorkspaceProvider: Component<ParentProps<{ client?: RoutePlannerClient }>> = (
  props,
) => {
  const honoClient = useHonoClientContext();
  const defaultPlanner = createRoutePlannerClient(honoClient);
  const planner = () => props.client ?? defaultPlanner;

  const library = createMemo(() => planner().list());
  const [saving, setSaving] = createOptimistic(false);
  const [error, setError] = createSignal<RouteWorkspaceFailure | null>(null);
  const [profileHover, setProfileHover] = createSignal<number | null>(null);
  const [draft, setDraft] = createStore<RouteDraft>(emptyDraft());

  let nextPointId = 0;
  let geometryKey: string | null = null;
  let routeRequestId = 0;

  const resetDraft = () => {
    nextPointId = 0;
    geometryKey = null;
    routeRequestId += 1;
    setProfileHover(null);
    setDraft((current) => {
      current.id = null;
      current.name = "";
      current.folderId = null;
      current.points = [];
      current.geometry = null;
      current.routing = false;
      current.routingError = null;
      current.done = false;
      current.visible = true;
      current.dirty = false;
    });
  };

  const applySavedDraft = (route: RoutePlan) => {
    const points = toDraftPoints(route.points);
    nextPointId = points.length;
    geometryKey =
      route.geometry === null ? null : waypointsKey(route.points.map((point) => point.coordinates));
    routeRequestId += 1;
    setProfileHover(null);
    setDraft((current) => {
      current.id = route.id;
      current.name = route.name;
      current.folderId = route.folderId;
      current.points = points;
      current.geometry = route.geometry;
      current.routing = false;
      current.routingError = null;
      current.done = route.done;
      current.visible = route.visible;
      current.dirty = false;
    });
  };

  /**
   * Asks the router to pin the current draft to trails and roads. The request
   * id makes a late answer for an older point list unable to overwrite a newer
   * one. `ensure` reuses geometry that already matches the current legs so a
   * save does not repeat a preview it just showed.
   */
  const requestDraftRoute = async (
    waypointPairs: readonly [number, number][],
    { reuseCurrent = false }: { reuseCurrent?: boolean } = {},
  ): Promise<RouteGeometry | null> => {
    const waypoints = waypointPairs.map(
      ([longitude, latitude]) => [longitude, latitude] as [number, number],
    );
    const key = waypointsKey(waypoints);

    if (waypoints.length < 2) {
      routeRequestId += 1;
      geometryKey = null;
      setDraft((current) => {
        current.geometry = null;
        current.routing = false;
        current.routingError = null;
      });
      return null;
    }

    if (reuseCurrent && draft.geometry !== null && geometryKey === key) {
      return draft.geometry;
    }

    const requestId = (routeRequestId += 1);
    setDraft((current) => {
      current.routing = true;
      current.routingError = null;
    });

    try {
      const geometry = await planner().route(waypoints);

      if (requestId !== routeRequestId) {
        return null;
      }

      geometryKey = key;
      setDraft((current) => {
        current.geometry = geometry;
        current.routing = false;
      });

      return geometry;
    } catch (error_) {
      if (requestId !== routeRequestId) {
        return null;
      }

      geometryKey = null;
      const failure = toFailure(error_);
      setDraft((current) => {
        current.geometry = null;
        current.routing = false;
        current.routingError = failure.code;
      });

      return null;
    }
  };

  /** A point change invalidates the cached line, then asks for a new one. */
  const refreshDraftRoute = (points: readonly RoutePoint[]) => {
    geometryKey = null;
    setProfileHover(null);
    void requestDraftRoute(toWaypoints(points));
  };

  const updateRoute = action(async function* (routeId: string, patch: UpdateRouteInput) {
    setSaving(true);
    setError(null);

    try {
      await planner().update(routeId, patch);
      yield;

      setDraft((current) => {
        if (current.id !== routeId) {
          return;
        }

        if (patch.folderId !== undefined) {
          current.folderId = patch.folderId;
        }

        if (patch.done !== undefined) {
          current.done = patch.done;
        }

        if (patch.visible !== undefined) {
          current.visible = patch.visible;
        }
      });

      void refreshSource(library);
    } catch (error_) {
      yield;
      setError(toFailure(error_));
    }
  });

  const persistDraft = action(async function* (
    mode: "save" | "saveAsNew",
    details?: RouteDraftDetails,
  ) {
    const currentId = mode === "save" ? draft.id : null;
    const name = (details?.name ?? draft.name).trim();
    const folderId = details ? details.folderId : draft.folderId;
    const points = toRoutePlanPoints(draft.points);
    const done = draft.done;
    const visible = draft.visible;

    if (name.length === 0) {
      setError({ code: "invalid_route", message: "A route needs a name before it can be saved." });
      return null;
    }

    setSaving(true);
    setError(null);

    try {
      // Saving pins the line the planner is showing. If routing failed earlier,
      // the route is still saved with its stops and a straight-line preview.
      const geometry =
        points.length > 1
          ? await requestDraftRoute(
              points.map((point) => point.coordinates),
              { reuseCurrent: true },
            )
          : null;
      const saved = currentId
        ? await planner().update(currentId, { name, folderId, points, geometry, done, visible })
        : await planner().create({ name, folderId, points, geometry, done, visible });

      yield;
      applySavedDraft(saved);
      void refreshSource(library);
      return saved;
    } catch (error_) {
      yield;
      setError(toFailure(error_));
      return null;
    }
  });

  const removeRoute = action(async function* (routeId: string) {
    const wasOpen = draft.id === routeId;
    setSaving(true);
    setError(null);

    try {
      await planner().remove(routeId);
      yield;

      if (wasOpen) {
        resetDraft();
      }

      void refreshSource(library);
    } catch (error_) {
      yield;
      setError(toFailure(error_));
    }
  });

  const addFolder = action(async function* (name: string) {
    setSaving(true);
    setError(null);

    try {
      const folder = await planner().createFolder({ name: name.trim() });
      yield;
      void refreshSource(library);
      return folder;
    } catch (error_) {
      yield;
      setError(toFailure(error_));
      return null;
    }
  });

  const renameFolderAction = action(async function* (folderId: string, name: string) {
    setSaving(true);
    setError(null);

    try {
      await planner().updateFolder(folderId, { name: name.trim() });
      yield;
      void refreshSource(library);
    } catch (error_) {
      yield;
      setError(toFailure(error_));
    }
  });

  const removeFolder = action(async function* (folderId: string) {
    const draftWasInFolder = draft.folderId === folderId;
    setSaving(true);
    setError(null);

    try {
      await planner().removeFolder(folderId);
      yield;

      if (draftWasInFolder) {
        setDraft((current) => {
          current.folderId = null;
        });
      }

      void refreshSource(library);
    } catch (error_) {
      yield;
      setError(toFailure(error_));
    }
  });

  const updateFolderVisibility = action(async function* (folderId: string, visible: boolean) {
    const draftWasInFolder = draft.folderId === folderId && draft.id !== null;
    setSaving(true);
    setError(null);

    try {
      await planner().setFolderVisibility(folderId, visible);
      yield;

      if (draftWasInFolder) {
        setDraft((current) => {
          current.visible = visible;
        });
      }

      void refreshSource(library);
    } catch (error_) {
      yield;
      setError(toFailure(error_));
    }
  });

  const value: RouteWorkspace = {
    routes: () => library().routes,
    folders: () => library().folders,
    draft,
    profileHover,
    setProfileHover,
    saving,
    error,
    clearError: () => setError(null),
    refresh: async () => refreshSource(library),

    addPoint: (point, placement = "end") => {
      nextPointId += 1;
      const next: RoutePoint = { ...point, id: `route-point-${nextPointId}` };
      let nextPoints: RoutePoint[] = [];

      setDraft((current) => {
        if (current.points.some((existing) => existing.key === point.key)) {
          nextPoints = [...current.points];
          return;
        }

        current.points = addRoutePoint(current.points, next, placement);
        nextPoints = [...current.points];
        current.dirty = true;
      });

      refreshDraftRoute(nextPoints);
    },

    hasPoint: (key) => draft.points.some((point) => point.key === key),

    retryRoute: () => requestDraftRoute(toWaypoints(draft.points)),

    removePoint: (id) => {
      let nextPoints: RoutePoint[] = [];

      setDraft((current) => {
        current.points = removeRoutePoint(current.points, id);
        nextPoints = [...current.points];
        current.dirty = true;
      });

      refreshDraftRoute(nextPoints);
    },

    movePoint: (from, to) => {
      let nextPoints: RoutePoint[] = [];

      setDraft((current) => {
        current.points = moveRoutePoint(current.points, from, to);
        nextPoints = [...current.points];
        current.dirty = true;
      });

      refreshDraftRoute(nextPoints);
    },

    reverse: () => {
      let nextPoints: RoutePoint[] = [];

      setDraft((current) => {
        current.points = reverseRoutePoints(current.points);
        nextPoints = [...current.points];
        current.dirty = true;
      });

      refreshDraftRoute(nextPoints);
    },

    clearPoints: () => {
      setDraft((current) => {
        current.points = [];
        current.dirty = true;
      });

      refreshDraftRoute([]);
    },

    newDraft: resetDraft,

    openRoute: (route) => {
      applySavedDraft(route);

      // Older routes were saved before routing existed; draw their stops while
      // the router finds the line instead of leaving the map blank.
      if (route.geometry === null && route.points.length > 1) {
        void requestDraftRoute(route.points.map((point) => point.coordinates));
      }
    },

    saveDraft: (details) => persistDraft("save", details),
    saveAsNew: (details) => persistDraft("saveAsNew", details),
    deleteRoute: (routeId) => removeRoute(routeId),
    setRouteVisibility: (routeId, visible) => updateRoute(routeId, { visible }),
    setRouteDone: (routeId, done) => updateRoute(routeId, { done }),
    moveRouteToFolder: (routeId, folderId) => updateRoute(routeId, { folderId }),
    createFolder: (name) => addFolder(name),
    renameFolder: (folderId, name) => renameFolderAction(folderId, name),
    deleteFolder: (folderId) => removeFolder(folderId),
    setFolderVisibility: (folderId, visible) => updateFolderVisibility(folderId, visible),
  };

  return <RouteWorkspaceContext value={value}>{props.children}</RouteWorkspaceContext>;
};

export const useRouteWorkspace = () => useContext(RouteWorkspaceContext);
