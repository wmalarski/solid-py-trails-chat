import { flatten, resolveTemplate, translator } from "@solid-primitives/i18n";
import {
  type Accessor,
  type Component,
  createContext,
  createMemo,
  createSignal,
  type ParentProps,
  useContext,
} from "solid-js";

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
      "Waymarked hiking routes from OpenStreetMap. Drag to pan, scroll or pinch to zoom.",
    loading: "Loading map…",
    trails: {
      loading: "Loading trails…",
      error: "Trail data unavailable",
    },
    error: {
      title: "Map unavailable",
      fallback: "The map could not be loaded.",
    },
    attribution: "Trail data © OpenStreetMap contributors",
    routes: "Marked routes: {{count}}",
    popup: {
      fallbackName: "Hiking route",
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
    },
    network: {
      local: "Local route",
      regional: "Regional route",
      national: "National route",
      international: "International route",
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

  const t: Accessed<typeof translate> = (path, ...args) => {
    return translate()(path, ...args);
  };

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
