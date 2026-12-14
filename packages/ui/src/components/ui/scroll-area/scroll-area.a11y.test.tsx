import { expectNoA11yViolations } from "@ui/test/a11y";
import { For } from "solid-js";
import { describe, it } from "vite-plus/test";

import { ScrollArea } from "./scroll-area";

const routes = Array.from({ length: 12 }, (_, index) => `Trail ${index + 1}`);

const ScrollAreaExample = () => (
  <ScrollArea type="auto" class="h-56 w-64 rounded-lg border">
    <ul class="flex flex-col gap-1 p-2">
      <For each={routes}>{(route) => <li class="rounded-md px-2 py-1 text-sm">{route}</li>}</For>
    </ul>
  </ScrollArea>
);

describe("ScrollArea", () => {
  it("has no WCAG violations with an overflowing list", async () => {
    await expectNoA11yViolations(() => <ScrollAreaExample />);
  });
});
