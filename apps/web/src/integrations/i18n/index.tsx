import { flatten, resolveTemplate, translator } from "@solid-primitives/i18n";
import type { Accessor, Component, ParentProps } from "solid-js";
import { createContext, createMemo, createSignal, useContext } from "solid-js";

const enDict = {
  app: {
    title: "Trails Chat",
    tagline: "Solid 2 on the edge, Python behind a service binding.",
  },
  chat: {
    title: "Trail assistant",
    description: "Ask about a trail, a route, or the best season to hike.",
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
    add: "Add to route",
    added: "Added to route",
    reverse: "Reverse order",
    clear: "Clear route",
    remove: "Remove {{name}}",
    moveUp: "Move {{name}} up",
    moveDown: "Move {{name}} down",
    custom: {
      name: "Point on map",
      detail: "Custom map point",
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
