import { flatten, resolveTemplate, translator } from "@solid-primitives/i18n";
import type { Accessor, Component, ParentProps } from "solid-js";
import { createContext, createMemo, createSignal, useContext } from "solid-js";

const enDict = {
  app: {
    title: "Trail Planner",
    tagline: "Explore hiking trails, plan routes, and get advice from the trail assistant.",
  },
  tabs: {
    label: "Workspace view",
    chat: "Chat",
    planner: "Planner",
    routes: "Routes",
  },
  chat: {
    title: "Trail assistant",
    description: "Ask about a trail, a route, or the best season to hike.",
    context: {
      label: "Route context",
      placeholder: "Add saved routes to the question…",
      empty: "No matching saved routes.",
      loading: "Loading routes…",
      selected: "Selected routes",
      selectedCount: "{{count}} selected",
      remove: "Remove {{name}}",
      edit: "Edit {{name}}",
      editLabel: "Edit",
      error: {
        title: "Routes unavailable",
        fallback: "The saved routes could not be loaded, so no route context can be added.",
      },
    },
    empty: "No messages yet. Ask about a trail to get started.",
    role: {
      user: "user",
      assistant: "assistant",
    },
    error: {
      title: "Request failed",
      fallback: "Chat request failed.",
    },
    input: {
      label: "Message",
      placeholder: "Ask about a trail…",
    },
    send: "Send",
    sending: "Sending…",
  },
  map: {
    title: "Trail map",
    description:
      "Waymarked hiking routes, peaks, passes, viewpoints, and mountain huts from OpenStreetMap. Drag to pan, scroll or pinch to zoom.",
    loading: "Loading map…",
    trails: {
      loading: "Loading trails…",
      error: "Trail data unavailable",
    },
    error: {
      title: "Map unavailable",
      fallback: "The map could not be loaded.",
    },
    attribution: "Map data © OpenStreetMap contributors",
    routes: "Marked routes: {{count}}",
    showRoute: "Show on map: {{name}}",
    showRouteLabel: "Show on map",
    places: {
      peak: "Mountain peak",
      volcano: "Volcano",
      saddle: "Mountain pass",
      viewpoint: "Viewpoint",
      alpineHut: "Mountain hut",
      wildernessHut: "Wilderness hut",
      elevation: "{{metres}} m",
    },
    popup: {
      fallbackName: "Hiking route",
      endpoint: "Trail start / end",
      marking: "{{colour}} marking",
    },
    legend: {
      title: "Route marking",
      red: "Red",
      blue: "Blue",
      green: "Green",
      yellow: "Yellow",
      black: "Black",
      unmarked: "Unmarked",
      markers: "Map markers",
      peak: "Peak",
      pass: "Pass",
      volcano: "Volcano",
      viewpoint: "Viewpoint",
      hut: "Hut",
      wildHut: "Wild hut",
      endpoint: "Trail start/end",
    },
    network: {
      local: "Local route",
      regional: "Regional route",
      national: "National route",
      international: "International route",
    },
  },
  route: {
    title: "Route planner",
    description:
      "Add markers or any point on the map, then drag the list to set the visiting order.",
    empty: "No route points yet. Open a marker or click anywhere on the map to add a point.",
    count: "Route points: {{count}}",
    metrics: {
      title: "Route summary",
      distance: "Distance",
      ascent: "Ascent",
      descent: "Descent",
      routing: "Finding trails and roads…",
      unavailable: "Trail routing is unavailable, so the map shows straight lines.",
      retry: "Retry",
    },
    elevation: {
      title: "Elevation profile",
      range: "{{low}}–{{high}} m",
      label: "Elevation profile from {{low}} m to {{high}} m over {{distance}}.",
      hover: {
        distance: "Distance from start",
        altitude: "Altitude",
      },
      attribution: "Routing by BRouter · OpenStreetMap contributors",
    },
    surface: {
      title: "Route terrain",
      label: "Route terrain: {{breakdown}}.",
      types: {
        asphalt: "Asphalt",
        paved: "Paved",
        natural: "Natural terrain",
        unknown: "Unknown terrain",
      },
    },
    pointsLabel: "Route points",
    add: "Add to route",
    addStart: "Add to start",
    added: "Added to route",
    reverse: "Reverse order",
    clear: "Clear route",
    reset: "Reset",
    remove: "Remove {{name}}",
    reorder: "Reorder {{name}}",
    moveUp: "Move {{name}} up",
    moveDown: "Move {{name}} down",
    name: "Route name",
    namePlaceholder: "Name this route",
    folder: "Folder",
    noFolder: "No folder",
    save: "Save",
    saving: "Saving…",
    saveAsNew: "Save as new",
    saveDialog: {
      title: "Save route",
      description: "Name the route and choose where it belongs in the library.",
      titleAsNew: "Save as new route",
      descriptionAsNew: "Name the copy and choose where it belongs in the library.",
      confirm: "Save route",
    },
    unsaved: "Unsaved changes",
    saved: "Saved",
    custom: {
      name: "Point on map",
      detail: "Custom map point",
    },
    points: {
      none: "No points",
      kind: {
        place: "Place",
        endpoint: "Trail start / end",
        custom: "Custom point",
      },
    },
  },
  library: {
    title: "Route library",
    description: "Saved routes grouped by folder. Open one to edit it in the planner.",
    loading: "Loading routes…",
    error: {
      title: "Routes unavailable",
      fallback: "The saved routes could not be loaded.",
      code: "Error code: {{code}}",
      retry: "Retry",
    },
    newRoute: "New route",
    newFolder: "New folder",
    folderName: "Folder name",
    folderNamePlaceholder: "Folder name",
    createFolder: "Create folder",
    cancel: "Cancel",
    ungrouped: "Ungrouped",
    moreActions: "More actions for {{name}}",
    changeFolder: "Change folder",
    routeCount: "{{count}} routes",
    empty: "No saved routes yet. Plan a route and save it to see it here.",
    emptyFolder: "No routes in this folder.",
    edit: "Edit {{name}}",
    editLabel: "Edit",
    showLabel: "Show",
    hideLabel: "Hide",
    showAll: "Show all",
    hideAll: "Hide all",
    markDoneLabel: "Mark done",
    markNotDoneLabel: "Mark not done",
    deleteLabel: "Delete",
    useInChatLabel: "Use in chat",
    renameFolder: "Rename folder {{name}}",
    deleteFolder: "Delete folder {{name}}",
    confirmDeleteRoute: "Delete this route?",
    confirmDeleteFolder: "Delete this folder?",
    deleteRouteDescription: "“{{name}}” will be permanently deleted. This cannot be undone.",
    deleteFolderDescription: "“{{name}}” will be permanently deleted. Its routes become ungrouped.",
    badges: {
      done: "Done",
      notDone: "Not done",
      visible: "Visible",
      hidden: "Hidden",
    },
  },
};

type Locale = "en";

const dictionaries = { en: enDict };

type Accessed<T> = T extends Accessor<infer A> ? A : never;

const createI18nValue = () => {
  const [locale, setLocale] = createSignal<Locale>("en");

  const translate = createMemo(() => {
    const dict = flatten(dictionaries[locale()]);
    return translator(() => dict, resolveTemplate);
  });

  const t: Accessed<typeof translate> = (path, ...args) => translate()(path, ...args);

  return { locale, setLocale, t };
};

type I18nContextValue = ReturnType<typeof createI18nValue>;

const I18nContext = createContext<I18nContextValue | null>(null);

export const I18nContextProvider: Component<ParentProps> = (props) => {
  const value = createI18nValue();

  return <I18nContext value={value}>{props.children}</I18nContext>;
};

export const useI18n = () => {
  const context = useContext(I18nContext);

  if (!context) {
    throw new Error("I18nContext not found");
  }

  return context;
};
