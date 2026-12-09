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
};

export type Locale = "en";

const dictionaries = { en: enDict };

type Accessed<T> = T extends Accessor<infer A> ? A : never;

export const createI18nValue = () => {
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

export const I18nContext = createContext<I18nContextValue | null>(null);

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
