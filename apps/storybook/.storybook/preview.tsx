import "./preview.css";

import { mswLoader } from "msw-storybook-addon/csf3";
import type { Preview } from "storybook-solidjs-vite";
import { createDecorator } from "storybook-solidjs-vite";

import { withI18n } from "../../web/src/integrations/storybook/i18n-decorator";

/**
 * Mirrors `apps/web/src/Document.tsx`: the theme tokens switch on the
 * `dark` class, and the toolbar picks which one to preview.
 */
const withTheme = createDecorator((Story, context) => {
  // Docs renders each story on the light docs page, so preview it in the light
  // theme there; the toolbar chooses the canvas theme.
  const dark = context.viewMode !== "docs" && context.globals.theme !== "light";
  const root = document.documentElement;

  root.classList.toggle("dark", dark);
  root.style.colorScheme = dark ? "dark" : "light";

  return Story();
});

const preview: Preview = {
  // One Docs page per component, built from the Solid component-meta docgen.
  tags: ["autodocs"],
  decorators: [withTheme, withI18n],
  // Each story can declare handlers under `parameters.msw`; the loader starts
  // the service worker and resets story handlers between stories.
  loaders: [mswLoader()],
  initialGlobals: { theme: "dark" },
  globalTypes: {
    theme: {
      description: "Theme tokens",
      toolbar: {
        title: "Theme",
        icon: "mirror",
        items: [
          { value: "dark", title: "Dark" },
          { value: "light", title: "Light" },
        ],
        dynamicTitle: true,
      },
    },
  },
  parameters: {
    layout: "padded",
    controls: { expanded: true },
    options: {
      storySort: {
        order: ["UI", "Web"],
      },
    },
  },
};

export default preview;
