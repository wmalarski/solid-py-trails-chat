import { createSignal } from "solid-js";
import type { Meta, StoryObj } from "storybook-solidjs-vite";

import { Sortable, SortableHandle, SortableItem } from "./sortable";

const cities = ["Lisbon", "Oslo", "Kyoto"];

const SortableExample = (props: {
  orientation?: "vertical" | "horizontal" | "grid";
  class?: string;
}) => {
  const [items, setItems] = createSignal(cities);

  return (
    <Sortable
      aria-label="Cities"
      orientation={props.orientation}
      value={items()}
      onValueChange={(next) => setItems(next)}
      class={props.class}
    >
      {(city) => (
        <SortableItem
          value={city}
          class="flex items-center gap-2 rounded-lg border bg-muted/40 p-2"
        >
          <SortableHandle aria-label={`Move ${city}`} />
          <span class="text-sm font-medium">{city}</span>
        </SortableItem>
      )}
    </Sortable>
  );
};

const meta = {
  title: "UI/Sortable",
  component: SortableExample,
  args: { class: "w-80" },
} satisfies Meta<typeof SortableExample>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Drag a row by its handle, or pick it up with Space and use the arrow keys. */
export const Default: Story = {};

export const Horizontal: Story = {
  args: { orientation: "horizontal", class: "flex-wrap" },
};

export const Grid: Story = {
  args: { orientation: "grid", class: "grid w-80 grid-cols-3" },
};
