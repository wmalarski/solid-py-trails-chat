import { Label } from "@ui/components/ui/label";
import type { Meta, StoryObj } from "storybook-solidjs-vite";

import { Textarea } from "./textarea";

const TextareaExample = () => (
  <div class="grid w-80 gap-2">
    <Label for="route-notes">Route notes</Label>
    <Textarea id="route-notes" placeholder="Anything to remember about this route…" />
  </div>
);

const meta = {
  title: "UI/Textarea",
  component: TextareaExample,
} satisfies Meta<typeof TextareaExample>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
