import { expectNoA11yViolations } from "@ui/test/a11y";
import { createSignal } from "solid-js";
import { describe, it } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser/context";

import { Sortable, SortableHandle, SortableItem } from "./sortable";

const SortableExample = () => {
  const [items, setItems] = createSignal(["Lisbon", "Oslo", "Kyoto"]);

  return (
    <Sortable
      aria-label="Cities"
      value={items()}
      onValueChange={(next) => setItems(next)}
      class="w-80"
    >
      {(city) => (
        <SortableItem
          value={city}
          class="flex items-center gap-2 rounded-lg border bg-muted/40 p-2"
        >
          <SortableHandle aria-label={`Move ${city}`} />
          <span>{city}</span>
        </SortableItem>
      )}
    </Sortable>
  );
};

describe("Sortable", () => {
  it("has no WCAG violations as a labelled list", async () => {
    await expectNoA11yViolations(() => <SortableExample />);
  });

  it("has no WCAG violations while an item is picked up", async () => {
    await expectNoA11yViolations(() => <SortableExample />, {
      ready: async () => {
        await page.getByRole("button", { name: "Move Oslo" }).click();
        await userEvent.keyboard(" ");
      },
    });
  });
});
