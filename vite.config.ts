import solidV2 from "eslint-plugin-solid/configs/v2";
import { defineConfig } from "vite-plus";

export default defineConfig({
  staged: {
    "*": "vp check --fix",
  },
  fmt: {},
  lint: {
    jsPlugins: [{ name: "vite-plus", specifier: "vite-plus/oxlint-plugin" }, "eslint-plugin-solid"],
    settings: solidV2.settings,
    rules: { "vite-plus/prefer-vite-plus-imports": "error" },
    overrides: [
      {
        files: [
          "apps/web/src/**/*.{ts,tsx}",
          "apps/storybook/.storybook/**/*.{ts,tsx}",
          "packages/ui/src/**/*.{ts,tsx}",
        ],
        rules: solidV2.rules,
      },
    ],
    options: { typeAware: true, typeCheck: true },
  },
});
