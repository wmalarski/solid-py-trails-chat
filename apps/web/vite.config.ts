import { fileURLToPath } from "node:url";

import { cloudflare } from "@cloudflare/vite-plugin";
import solid from "@solidjs/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { visualizer } from "rollup-plugin-visualizer";
import { defineConfig, lazyPlugins } from "vite-plus";
import { playwright } from "vite-plus/test/browser-playwright";

export default defineConfig(({ mode }) => {
  // Vitest starts a normal Vite server, but the Worker's Start and Cloudflare
  // plugins expect the app's dev/build pipeline and do not serve a test page.
  // Tests only need Solid's TSX compiler and Tailwind's stylesheet.
  const testing = mode === "test";
  const analyze = process.env.BUNDLE_ANALYZE === "1";

  return {
    plugins: testing
      ? [solid({ extensions: [".jsx", ".tsx"] }), tailwindcss()]
      : lazyPlugins(() => [
          // Start mode generates `index.html` and the client entry from the
          // conventional `src/App.tsx` and `src/Document.tsx`, so there is no
          // hand-written mount file. Client mode (`ssr` off) keeps the SPA
          // build and emits a static `dist/client` for the Worker's assets.
          solid({ start: true, diagnostics: true }),
          tailwindcss(),
          cloudflare(),
          // `pnpm size:why` sets this flag to emit module-level stats (and
          // hidden source maps) for the analysis report. Normal builds skip
          // both, so their chunks stay byte-identical.
          ...(analyze
            ? [
                visualizer({
                  template: "raw-data",
                  filename: "bundle-stats.json",
                  emitFile: true,
                  sourcemap: true,
                }),
              ]
            : []),
        ]),
    resolve: {
      alias: {
        "~": fileURLToPath(new URL("./src", import.meta.url)),
        "@ui": fileURLToPath(new URL("../../packages/ui/src", import.meta.url)),
      },
    },
    // The UI SDK definition and its Solid adapter must share one core copy.
    // Otherwise Vite pre-bundles them separately and the primitive throws.
    // Keep the primitive entry raw so the Solid plugin compiles its JSX.
    optimizeDeps: { exclude: ["@ui-sdk/core", "@ui-sdk/solid/primitive"] },
    test: {
      // The file extension picks the runtime: `.test.ts` suites stay in Node,
      // and `.test.tsx` suites render components in a real browser. The `.a11y`
      // segment of `<name>.a11y.test.tsx` is descriptive; it does not select the
      // project.
      projects: [
        {
          extends: true,
          test: {
            name: "web:node",
            environment: "node",
            include: ["src/**/*.test.ts"],
            // MSW runs one interception server for the whole Node suite; tests
            // override handlers with `server.use(...)` and the setup resets them.
            setupFiles: ["./src/test/setup.ts"],
          },
        },
        {
          extends: true,
          test: {
            name: "web:browser",
            include: ["src/**/*.test.tsx"],
            setupFiles: ["./src/test/browser-setup.ts"],
            browser: {
              enabled: true,
              headless: true,
              provider: playwright(),
              instances: [{ browser: "chromium" }],
            },
          },
        },
      ],
    },
    build: {
      target: "esnext",
      // Analysis builds need source maps to attribute minified bytes to
      // modules. Leave `sourcemap` untouched otherwise: the Cloudflare plugin
      // already enables it for the Worker, and changing it would alter the
      // deployed chunk.
      ...(analyze ? { sourcemap: "hidden" as const } : {}),
      // MapLibre is a single lazy chunk (~1.1 MB minified); the warning would
      // only repeat what the explicit dynamic import already records.
      chunkSizeWarningLimit: 1200,
    },
    server: {
      host: "127.0.0.1",
    },
  };
});
