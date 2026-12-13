import { Label } from "@ui/components/ui/label";
import { For } from "solid-js";
import type { Meta, StoryObj } from "storybook-solidjs-vite";

import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "./combobox";

const routes = [
  { id: "route-alta-via-1", name: "Alta Via 1" },
  { id: "route-tour-du-mont-blanc", name: "Tour du Mont Blanc" },
  { id: "route-coastal-path", name: "Coastal path" },
];

const labelFor = (routeId: string) => routes.find((route) => route.id === routeId)?.name ?? routeId;

const SingleCombobox = () => (
  <div class="grid w-80 gap-2">
    <Label for="route-combobox">Route</Label>
    <Combobox defaultValue="route-alta-via-1" itemToLabel={labelFor}>
      <ComboboxInput id="route-combobox" placeholder="Search saved routes…" />
      <ComboboxContent>
        <ComboboxEmpty>No matching saved routes.</ComboboxEmpty>
        <ComboboxList>
          <For each={routes}>
            {(route) => (
              <ComboboxItem value={route.id} label={route.name}>
                {route.name}
              </ComboboxItem>
            )}
          </For>
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  </div>
);

const MultipleCombobox = () => (
  <div class="grid w-80 gap-2">
    <Label for="routes-combobox">Routes</Label>
    <Combobox
      multiple
      defaultValue={["route-alta-via-1", "route-coastal-path"]}
      itemToLabel={labelFor}
    >
      <ComboboxInput id="routes-combobox" placeholder="Add saved routes…" />
      <ComboboxContent>
        <ComboboxEmpty>No matching saved routes.</ComboboxEmpty>
        <ComboboxList>
          <For each={routes}>
            {(route) => (
              <ComboboxItem value={route.id} label={route.name}>
                {route.name}
              </ComboboxItem>
            )}
          </For>
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  </div>
);

const meta = {
  title: "UI/Combobox",
  component: SingleCombobox,
} satisfies Meta<typeof SingleCombobox>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Multiple: Story = {
  render: () => <MultipleCombobox />,
};
