import type { Meta, StoryObj } from "storybook-solidjs-vite";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./select";

const SelectExample = (props: { value?: string; placeholder?: string; disabled?: boolean }) => (
  <Select value={props.value} placeholder={props.placeholder} disabled={props.disabled}>
    <SelectTrigger aria-label="Folder">
      <SelectValue />
    </SelectTrigger>
    <SelectContent>
      <SelectItem value="alpine">Alpine</SelectItem>
      <SelectItem value="coast">Coast</SelectItem>
      <SelectItem value="desert">Desert</SelectItem>
    </SelectContent>
  </Select>
);

const meta = {
  title: "UI/Select",
  component: SelectExample,
  args: { value: "alpine" },
} satisfies Meta<typeof SelectExample>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Placeholder: Story = {
  args: { value: undefined, placeholder: "No folder" },
};

export const Disabled: Story = {
  args: { value: "alpine", disabled: true },
};
