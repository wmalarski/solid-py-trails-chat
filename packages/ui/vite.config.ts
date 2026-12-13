import { fileURLToPath } from "node:url";

import solid from "@solidjs/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite-plus";
import { playwright } from "vite-plus/test/browser-playwright";

export default defineConfig({
  plugins: [solid({ extensions: [".jsx", ".tsx"] }), tailwindcss()],
  // The UI SDK definition and its Solid adapter must share one core copy.
  // Otherwise Vite pre-bundles them separately and the primitive throws.
  // Keep the primitive entry raw so the Solid plugin compiles its JSX.
  optimizeDeps: { exclude: ["@ui-sdk/core", "@ui-sdk/solid/primitive"] },
  resolve: {
    // The Solid UI CLI and the component tests import through `@ui/*`, which
    // maps to this package's `src` in `tsconfig.json`.
    alias: {
      "@ui": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    // Every UI test renders Solid components, so the package has a single
    // browser project. The root `vite.config.ts` collects it with the web
    // package's projects; add a Node project here if the package grows
    // non-component tests.
    name: "ui:browser",
    include: ["src/**/*.test.tsx"],
    setupFiles: ["./src/test/browser-setup.ts"],
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      instances: [{ browser: "chromium" }],
    },
  },
});
