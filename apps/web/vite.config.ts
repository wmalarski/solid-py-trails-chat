import { fileURLToPath } from "node:url";
import { cloudflare } from "@cloudflare/vite-plugin";
import solid from "@solidjs/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, lazyPlugins } from "vite-plus";

export default defineConfig({
  plugins: lazyPlugins(() => [
    // Start mode generates `index.html` and the client entry, so there is no
    // hand-written mount file. Client mode (`ssr` off) keeps the existing SPA
    // build and still emits a static `dist/client` for the Worker's assets.
    solid({
      start: {
        app: "./src/client/app.tsx",
        document: "./src/client/document.tsx",
      },
      extensions: [".jsx", ".tsx"],
      diagnostics: true,
    }),
    tailwindcss(),
    cloudflare(),
  ]),
  resolve: {
    alias: {
      "@ui": fileURLToPath(new URL("../../packages/ui/src", import.meta.url)),
    },
  },
  build: {
    target: "esnext",
  },
  server: {
    host: "127.0.0.1",
  },
});
