import { Button } from "@ui/components/ui/button";
import { ChevronDown } from "@ui/icons";
import type { Meta, StoryObj } from "storybook-solidjs-vite";

import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "./collapsible";

const CollapsibleExample = (props: { defaultOpen?: boolean }) => (
  <Collapsible defaultOpen={props.defaultOpen} class="w-80 gap-2">
    <CollapsibleTrigger
      render={(triggerProps) => (
        <Button
          {...triggerProps}
          variant="ghost"
          size="sm"
          class="group/trigger w-full justify-between"
        />
      )}
    >
      <span>Route context</span>
      <ChevronDown
        aria-hidden="true"
        class="transition-transform group-aria-expanded/trigger:rotate-180"
      />
    </CollapsibleTrigger>
    <CollapsibleContent class="flex flex-col gap-1.5 rounded-lg border bg-muted/30 p-3">
      <p class="text-sm font-medium">Selected routes</p>
      <ol class="flex max-h-40 flex-col gap-1 overflow-y-auto text-sm">
        <li>Alta Via 1</li>
        <li>Tour du Mont Blanc</li>
        <li>Coastal path</li>
      </ol>
    </CollapsibleContent>
  </Collapsible>
);

const meta = {
  title: "UI/Collapsible",
  component: CollapsibleExample,
  args: { defaultOpen: true },
} satisfies Meta<typeof CollapsibleExample>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Closed: Story = {
  args: { defaultOpen: false },
};
