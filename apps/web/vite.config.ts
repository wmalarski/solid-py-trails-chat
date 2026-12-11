import { fileURLToPath } from "node:url";
import { cloudflare } from "@cloudflare/vite-plugin";
import solid from "@solidjs/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, lazyPlugins } from "vite-plus";

export default defineConfig({
  plugins: lazyPlugins(() => [
    // Start mode generates `index.html` and the client entry from the
    // conventional `src/App.tsx` and `src/Document.tsx`, so there is no
    // hand-written mount file. Client mode (`ssr` off) keeps the SPA build and
    // emits a static `dist/client` for the Worker's assets.
    solid({ start: true, diagnostics: true }),
    tailwindcss(),
    cloudflare(),
  ]),
  resolve: {
    alias: {
      "~": fileURLToPath(new URL("./src", import.meta.url)),
      "@ui": fileURLToPath(new URL("../../packages/ui/src", import.meta.url)),
    },
  },
  build: {
    target: "esnext",
    // MapLibre is a single lazy chunk (~1.1 MB minified); the warning would only
    // repeat what the explicit dynamic import already records.
    chunkSizeWarningLimit: 1200,
  },
  server: {
    host: "127.0.0.1",
  },
});
