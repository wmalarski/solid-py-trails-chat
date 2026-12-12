import { createJSXDecorator } from "storybook-solidjs-vite";

import { I18nContextProvider } from "~/integrations/i18n";

/**
 * Provides `I18nContext` to stories, so components that call `useI18n()` render
 * without every story wrapping them in `I18nContextProvider` by hand.
 *
 * Registered once in `apps/storybook/.storybook/preview.tsx`, which applies it
 * to every story in the workspace. The provider is inert for the `UI/*` stories
 * that do not read translations.
 *
 * `createJSXDecorator` keeps the provider mounted while args and globals update;
 * a plain decorator would remount it on every Storybook update.
 */
export const withI18n = createJSXDecorator((Story) => (
  <I18nContextProvider>
    <Story />
  </I18nContextProvider>
));
