import { Button } from "@ui/components/ui/button";
import type { Meta, StoryObj } from "storybook-solidjs-vite";

import { Spinner } from "./spinner";

const meta = {
  title: "UI/Spinner",
  component: Spinner,
} satisfies Meta<typeof Spinner>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Sizes: Story = {
  render: () => (
    <div class="flex items-center gap-4">
      <Spinner class="size-3" />
      <Spinner />
      <Spinner class="size-6" />
      <Spinner class="size-8" />
    </div>
  ),
};

export const InButton: Story = {
  render: () => (
    <Button disabled>
      <Spinner data-icon="inline-start" />
      Sending…
    </Button>
  ),
};
