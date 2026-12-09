import { defineMain } from "storybook-solidjs-vite";

/**
 * Storybook runs in its own workspace app so the Cloudflare Vite plugin (and
 * its Worker environment) stays out of the preview. Stories live beside the
 * components they document, in `packages/ui` and `apps/web`.
 */
export default defineMain({
  framework: {
    name: "storybook-solidjs-vite",
    options: {},
  },
  stories: [
    "../../../packages/ui/src/**/*.stories.@(ts|tsx)",
    "../../web/src/**/*.stories.@(ts|tsx)",
  ],
  addons: ["@storybook/addon-docs"],
});
