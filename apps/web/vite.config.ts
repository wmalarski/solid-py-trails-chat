import { cloudflare } from "@cloudflare/vite-plugin";
import solid from "@solidjs/vite-plugin";
import { defineConfig, lazyPlugins } from "vite-plus";

export default defineConfig({
  plugins: lazyPlugins(() => [solid(), cloudflare()]),
  build: {
    target: "esnext",
  },
  server: {
    host: "127.0.0.1",
  },
});
