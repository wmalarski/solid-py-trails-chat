import { Spinner } from "@ui/components/ui/spinner";
import { Route } from "@ui/icons";
import type { Meta, StoryObj } from "storybook-solidjs-vite";

import { Button } from "./button";

const meta = {
  title: "UI/Button",
  component: Button,
  args: { children: "Plan a hike" },
} satisfies Meta<typeof Button>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Variants: Story = {
  render: () => (
    <div class="flex flex-wrap items-center gap-2">
      <Button>Default</Button>
      <Button variant="outline">Outline</Button>
      <Button variant="secondary">Secondary</Button>
      <Button variant="ghost">Ghost</Button>
      <Button variant="destructive">Destructive</Button>
      <Button variant="link">Link</Button>
    </div>
  ),
};

export const Sizes: Story = {
  render: () => (
    <div class="flex flex-wrap items-center gap-2">
      <Button size="xs">Extra small</Button>
      <Button size="sm">Small</Button>
      <Button>Default</Button>
      <Button size="lg">Large</Button>
      <Button size="icon" aria-label="Route">
        <Route aria-hidden="true" />
      </Button>
      <Button size="icon-sm" aria-label="Route">
        <Route aria-hidden="true" />
      </Button>
      <Button size="icon-lg" aria-label="Route">
        <Route aria-hidden="true" />
      </Button>
    </div>
  ),
};

export const WithIcon: Story = {
  render: () => (
    <Button>
      <Route aria-hidden="true" data-icon="inline-start" />
      Plan a route
    </Button>
  ),
};

export const Loading: Story = {
  render: () => (
    <Button disabled>
      <Spinner data-icon="inline-start" />
      Sending…
    </Button>
  ),
};

export const Disabled: Story = {
  args: { disabled: true },
};

/** `render` swaps the element while the SDK keeps the button behavior. */
export const AsLink: Story = {
  render: () => (
    <Button render={(part) => <a href="#trail-guide" {...part} />}>Open the trail guide</Button>
  ),
};
