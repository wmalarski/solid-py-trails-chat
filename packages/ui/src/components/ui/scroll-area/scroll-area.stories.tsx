import { For } from "solid-js";
import type { Meta, StoryObj } from "storybook-solidjs-vite";

import { ScrollArea } from "./scroll-area";

const routes = Array.from({ length: 12 }, (_, index) => `Trail ${index + 1}`);

const ScrollAreaExample = () => (
  <ScrollArea type="auto" class="h-56 w-64 rounded-lg border">
    <ul class="flex flex-col gap-1 p-2">
      <For each={routes}>
        {(route) => <li class="rounded-md px-2 py-1 text-sm hover:bg-muted">{route}</li>}
      </For>
    </ul>
  </ScrollArea>
);

const meta = {
  title: "UI/Scroll Area",
  component: ScrollAreaExample,
} satisfies Meta<typeof ScrollAreaExample>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
