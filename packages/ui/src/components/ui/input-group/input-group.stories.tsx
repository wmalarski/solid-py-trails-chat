import { Label } from "@ui/components/ui/label";
import type { Meta, StoryObj } from "storybook-solidjs-vite";

import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "./input-group";

const InputGroupExample = () => (
  <div class="grid w-80 gap-2">
    <Label for="route-distance">Route distance</Label>
    <InputGroup>
      <InputGroupInput id="route-distance" placeholder="12.5" />
      <InputGroupAddon align="inline-end">
        <InputGroupText>km</InputGroupText>
      </InputGroupAddon>
    </InputGroup>
  </div>
);

const meta = {
  title: "UI/Input Group",
  component: InputGroupExample,
} satisfies Meta<typeof InputGroupExample>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
