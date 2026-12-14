import { HydrationScript } from "@solidjs/web";
import type { ParentProps } from "solid-js";

/**
 * The HTML document shell for the start-mode build.
 *
 * Start mode generates `index.html` and the client entry, so this file replaces
 * the hand-written shell that used to live in `apps/web/index.html`. Keep
 * `{props.children}` in the body: the generated entry renders `<App />` there.
 * Start mode picks this file up from `src/Document.tsx` with no extra config;
 * adding `ssr: true` in `vite.config.ts` switches it to streaming SSR without
 * changing this file.
 */
export default function Document(props: ParentProps) {
  return (
    <html lang="en" class="dark">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>Trail Planner</title>
        <HydrationScript />
      </head>
      <body>{props.children}</body>
    </html>
  );
}
