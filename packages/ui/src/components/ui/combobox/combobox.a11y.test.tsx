import { Label } from "@ui/components/ui/label";
import { expectNoA11yViolations } from "@ui/test/a11y";
import { For } from "solid-js";
import { describe, expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser/context";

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
    <Label for="single-route">Route</Label>
    <Combobox defaultValue="route-alta-via-1" itemToLabel={labelFor}>
      <ComboboxInput id="single-route" placeholder="Search saved routes…" />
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
    <Label for="multiple-routes">Routes</Label>
    <Combobox
      multiple
      defaultValue={["route-alta-via-1", "route-coastal-path"]}
      itemToLabel={labelFor}
    >
      <ComboboxInput id="multiple-routes" placeholder="Add saved routes…" />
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

describe("Combobox", () => {
  it("has no WCAG violations while closed", async () => {
    const results = await expectNoA11yViolations(() => <SingleCombobox />);

    expect(results.passes.map((rule) => rule.id)).toContain("label");
  });

  it("has no WCAG violations while open", async () => {
    await expectNoA11yViolations(() => <SingleCombobox />, {
      ready: async () => {
        await page.getByRole("combobox", { name: "Route" }).click();
        await expect
          .element(page.getByRole("option", { name: "Tour du Mont Blanc" }))
          .toBeVisible();
      },
    });
  });

  it("has no WCAG violations with several selected values", async () => {
    await expectNoA11yViolations(() => <MultipleCombobox />);
  });
});
