import type { Meta, StoryObj } from "storybook-solidjs-vite";

import { Separator } from "./separator";

const meta = {
  title: "UI/Separator",
  component: Separator,
} satisfies Meta<typeof Separator>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <div class="flex max-w-sm flex-col gap-4 text-sm">
      <div class="flex flex-col gap-1.5">
        <div class="leading-none font-medium">Trail conditions</div>
        <div class="text-muted-foreground">Updated this morning</div>
      </div>
      <Separator />
      <div>Ridge paths are clear, but the north-facing gullies still hold snow.</div>
    </div>
  ),
};

export const Vertical: Story = {
  render: () => (
    <div class="flex h-5 items-center gap-4 text-sm">
      <div>Distance</div>
      <Separator orientation="vertical" />
      <div>Ascent</div>
      <Separator orientation="vertical" />
      <div>Time</div>
    </div>
  ),
};

export const List: Story = {
  render: () => (
    <div class="flex w-full max-w-sm flex-col gap-2 text-sm">
      <dl class="flex items-center justify-between">
        <dt>Distance</dt>
        <dd class="text-muted-foreground">14.2 km</dd>
      </dl>
      <Separator />
      <dl class="flex items-center justify-between">
        <dt>Ascent</dt>
        <dd class="text-muted-foreground">860 m</dd>
      </dl>
      <Separator />
      <dl class="flex items-center justify-between">
        <dt>Time</dt>
        <dd class="text-muted-foreground">5 h 30 min</dd>
      </dl>
    </div>
  ),
};
