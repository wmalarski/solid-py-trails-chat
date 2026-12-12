import { Label } from "@ui/components/ui/label";
import type { Meta, StoryObj } from "storybook-solidjs-vite";

import { Input } from "./input";

const meta = {
  title: "UI/Input",
  component: Input,
  args: { placeholder: "Ask about a trail…" },
} satisfies Meta<typeof Input>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithLabel: Story = {
  render: () => (
    <div class="grid w-80 gap-2">
      <Label for="input-with-label">Message</Label>
      <Input id="input-with-label" placeholder="Ask about a trail…" />
    </div>
  ),
};

export const Invalid: Story = {
  args: { "aria-invalid": "true", value: "Not a date", readonly: true },
};

export const Disabled: Story = {
  args: { disabled: true, value: "Locked while sending", readonly: true },
};

export const File: Story = {
  args: { type: "file" },
};
