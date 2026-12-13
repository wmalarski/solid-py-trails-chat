import { fileURLToPath } from "node:url";

import solid from "@solidjs/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite-plus";

const fromRoot = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  // Storybook loads this file itself (builder-vite); the Cloudflare plugin
  // stays in `apps/web` so the preview runs as a plain Vite app.
  plugins: [solid({ extensions: [".jsx", ".tsx"] }), tailwindcss()],
  // The UI SDK definition and its Solid adapter must share one core copy.
  // Otherwise Vite pre-bundles them separately and the primitive throws.
  // Keep the primitive entry raw so the Solid plugin compiles its JSX.
  optimizeDeps: { exclude: ["@ui-sdk/core", "@ui-sdk/solid/primitive"] },
  resolve: {
    alias: {
      // Web stories live beside their components and use the `~/*` alias from
      // `apps/web`; Storybook resolves it against that workspace's `src`.
      "~": fromRoot("../web/src"),
      // `@app/ui/*` resolves through the package exports; `@ui/*` is the
      // intra-package alias the Solid UI CLI writes into component sources.
      "@ui": fromRoot("../../packages/ui/src"),
    },
  },
  build: {
    target: "esnext",
  },
  server: {
    host: "127.0.0.1",
    port: 6006,
  },
});
