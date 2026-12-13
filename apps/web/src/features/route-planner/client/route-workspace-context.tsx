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
  RoutePlan,
  RoutePlanPoint,
  RoutePlansResponse,
  UpdateRouteInput,
} from "~/features/route-planner/worker/contract";
import { useHonoClientContext } from "~/integrations/hono-client/hono-client-context";

import type { RoutePlannerClient } from "./route-planner-client";
import { createRoutePlannerClient, RoutePlannerApiError } from "./route-planner-client";
import type { NewRoutePoint, RoutePoint } from "./route-planner-model";
import { moveRoutePoint, removeRoutePoint, reverseRoutePoints } from "./route-planner-model";

/** The editable copy of a route shown by the planner and mirrored on the map. */
type RouteDraft = {
  id: string | null;
  name: string;
  folderId: string | null;
  points: RoutePoint[];
  done: boolean;
  visible: boolean;
  dirty: boolean;
};

/** A stable failure the UI can translate without parsing an Error message. */
type RouteWorkspaceFailure = {
  code: string;
  message: string;
};

/** Everything the planner, route library, and map share. */
export type RouteWorkspace = {
  routes: () => RoutePlan[];
  folders: () => RouteFolder[];
  draft: RouteDraft;
  saving: () => boolean;
  error: () => RouteWorkspaceFailure | null;
  clearError: () => void;
  refresh: () => Promise<RoutePlansResponse>;
  addPoint: (point: NewRoutePoint) => void;
  hasPoint: (key: string) => boolean;
  removePoint: (id: string) => void;
  movePoint: (from: number, to: number) => void;
  reverse: () => void;
  clearPoints: () => void;
  newDraft: () => void;
  openRoute: (route: RoutePlan) => void;
  setDraftName: (name: string) => void;
  setDraftFolder: (folderId: string | null) => void;
  setDraftDone: (done: boolean) => void;
  setDraftVisible: (visible: boolean) => void;
  saveDraft: () => Promise<RoutePlan | null>;
  saveAsNew: () => Promise<RoutePlan | null>;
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
  done: false,
  visible: true,
  dirty: false,
});

const toDraftPoints = (points: readonly RoutePlanPoint[]): RoutePoint[] =>
  points.map((point, index) => ({ ...point, id: `route-point-${index + 1}` }));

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
  const [draft, setDraft] = createStore<RouteDraft>(emptyDraft());

  let nextPointId = 0;

  const resetDraft = () => {
    nextPointId = 0;
    setDraft((current) => {
      current.id = null;
      current.name = "";
      current.folderId = null;
      current.points = [];
      current.done = false;
      current.visible = true;
      current.dirty = false;
    });
  };

  const applySavedDraft = (route: RoutePlan) => {
    const points = toDraftPoints(route.points);
    nextPointId = points.length;
    setDraft((current) => {
      current.id = route.id;
      current.name = route.name;
      current.folderId = route.folderId;
      current.points = points;
      current.done = route.done;
      current.visible = route.visible;
      current.dirty = false;
    });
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

  const persistDraft = action(async function* (mode: "save" | "saveAsNew") {
    const currentId = mode === "save" ? draft.id : null;
    const name = draft.name.trim();
    const folderId = draft.folderId;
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
      const saved = currentId
        ? await planner().update(currentId, { name, folderId, points, done, visible })
        : await planner().create({ name, folderId, points, done, visible });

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
    saving,
    error,
    clearError: () => setError(null),
    refresh: async () => refreshSource(library),

    addPoint: (point) => {
      if (draft.points.some((existing) => existing.key === point.key)) {
        return;
      }

      nextPointId += 1;
      const next: RoutePoint = { ...point, id: `route-point-${nextPointId}` };

      setDraft((current) => {
        current.points.push(next);
        current.dirty = true;
      });
    },

    hasPoint: (key) => draft.points.some((point) => point.key === key),

    removePoint: (id) => {
      setDraft((current) => {
        current.points = removeRoutePoint(current.points, id);
        current.dirty = true;
      });
    },

    movePoint: (from, to) => {
      setDraft((current) => {
        current.points = moveRoutePoint(current.points, from, to);
        current.dirty = true;
      });
    },

    reverse: () => {
      setDraft((current) => {
        current.points = reverseRoutePoints(current.points);
        current.dirty = true;
      });
    },

    clearPoints: () => {
      setDraft((current) => {
        current.points = [];
        current.dirty = true;
      });
    },

    newDraft: resetDraft,

    openRoute: (route) => {
      const points = toDraftPoints(route.points);
      nextPointId = points.length;
      setDraft((current) => {
        current.id = route.id;
        current.name = route.name;
        current.folderId = route.folderId;
        current.points = points;
        current.done = route.done;
        current.visible = route.visible;
        current.dirty = false;
      });
    },

    setDraftName: (name) => {
      setDraft((current) => {
        current.name = name;
        current.dirty = true;
      });
    },

    setDraftFolder: (folderId) => {
      setDraft((current) => {
        current.folderId = folderId;
        current.dirty = true;
      });
    },

    setDraftDone: (done) => {
      setDraft((current) => {
        current.done = done;
        current.dirty = true;
      });
    },

    setDraftVisible: (visible) => {
      setDraft((current) => {
        current.visible = visible;
        current.dirty = true;
      });
    },

    saveDraft: () => persistDraft("save"),
    saveAsNew: () => persistDraft("saveAsNew"),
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
