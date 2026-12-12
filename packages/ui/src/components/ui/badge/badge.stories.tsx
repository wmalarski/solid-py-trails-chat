import type { Meta, StoryObj } from "storybook-solidjs-vite";

import type { BadgeProps } from "./badge";
import { Badge } from "./badge";

const meta = {
  title: "UI/Badge",
  component: Badge,
  args: { children: "Moderate" },
} satisfies Meta<BadgeProps>;

export default meta;
// `Badge` is polymorphic, so derive the args type from `BadgeProps` rather
// than from the generic component signature.
type Story = StoryObj<BadgeProps>;

export const Default: Story = {};

export const Variants: Story = {
  render: () => (
    <div class="flex flex-wrap items-center gap-2">
      <Badge>Default</Badge>
      <Badge variant="secondary">Secondary</Badge>
      <Badge variant="destructive">Closed</Badge>
      <Badge variant="outline">Outline</Badge>
      <Badge variant="ghost">Ghost</Badge>
      <Badge variant="link">Link</Badge>
    </div>
  ),
};

export const WithIcon: Story = {
  render: () => (
    <Badge variant="secondary">
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="m8 3 4 8 5-5 5 15H2L8 3z" />
      </svg>
      1,200 m
    </Badge>
  ),
};

/** `as` changes the element, so a badge can link to a filtered view. */
export const AsLink: Story = {
  render: () => (
    <Badge as="a" href="#difficulty">
      Hard
    </Badge>
  ),
};
