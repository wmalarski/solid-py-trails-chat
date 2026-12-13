import type { Meta, StoryObj } from "storybook-solidjs-vite";

import {
  Check,
  ChevronDown,
  CircleAlert,
  EllipsisVertical,
  GripVertical,
  LoaderCircle,
  Mountain,
  Route,
  X,
} from "./index";

const IconSet = () => (
  <div class="grid w-80 gap-2 text-sm">
    <p class="flex items-center gap-2 rounded-lg border p-2">
      <Check aria-hidden="true" />
      <span>Check</span>
    </p>
    <p class="flex items-center gap-2 rounded-lg border p-2">
      <ChevronDown aria-hidden="true" />
      <span>ChevronDown</span>
    </p>
    <p class="flex items-center gap-2 rounded-lg border p-2">
      <CircleAlert aria-hidden="true" />
      <span>CircleAlert</span>
    </p>
    <p class="flex items-center gap-2 rounded-lg border p-2">
      <EllipsisVertical aria-hidden="true" />
      <span>EllipsisVertical</span>
    </p>
    <p class="flex items-center gap-2 rounded-lg border p-2">
      <GripVertical aria-hidden="true" />
      <span>GripVertical</span>
    </p>
    <p class="flex items-center gap-2 rounded-lg border p-2">
      <LoaderCircle aria-hidden="true" />
      <span>LoaderCircle</span>
    </p>
    <p class="flex items-center gap-2 rounded-lg border p-2">
      <Mountain aria-hidden="true" />
      <span>Mountain</span>
    </p>
    <p class="flex items-center gap-2 rounded-lg border p-2">
      <Route aria-hidden="true" />
      <span>Route</span>
    </p>
    <p class="flex items-center gap-2 rounded-lg border p-2">
      <X aria-hidden="true" />
      <span>X</span>
    </p>
  </div>
);

const meta = {
  title: "UI/Icons",
  component: IconSet,
} satisfies Meta<typeof IconSet>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
