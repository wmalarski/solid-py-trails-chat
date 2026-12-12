import { Input } from "@ui/components/ui/input";
import type { Meta, StoryObj } from "storybook-solidjs-vite";

import { Label } from "./label";

const meta = {
  title: "UI/Label",
  component: Label,
  args: { children: "Message" },
} satisfies Meta<typeof Label>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithInput: Story = {
  render: () => (
    <div class="grid w-80 gap-2">
      <Label for="label-with-input">Message</Label>
      <Input id="label-with-input" placeholder="Ask about a trail…" />
    </div>
  ),
};
