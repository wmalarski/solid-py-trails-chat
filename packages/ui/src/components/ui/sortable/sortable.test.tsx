import { render } from "@solidjs/web";
import { createSignal } from "solid-js";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser/context";

import { Sortable, SortableHandle, SortableItem } from "./sortable";

const Example = (props: { onChange: (value: string[]) => void }) => {
  const [items, setItems] = createSignal(["Lisbon", "Oslo", "Kyoto"]);

  return (
    <Sortable
      aria-label="Cities"
      value={items()}
      onValueChange={(next) => {
        setItems(next);
        props.onChange(next);
      }}
    >
      {(city) => (
        <SortableItem value={city}>
          <SortableHandle aria-label={`Move ${city}`} />
          <span>{city}</span>
        </SortableItem>
      )}
    </Sortable>
  );
};

let cleanup: (() => void) | undefined;

afterEach(() => {
  cleanup?.();
  cleanup = undefined;
});

describe("Sortable", () => {
  it("reports the new order when an item moves with the keyboard", async () => {
    const changes: string[][] = [];
    const container = document.createElement("div");
    // oxlint-disable-next-line unicorn/prefer-dom-node-append -- HTMLRewriter merges an incompatible append() signature.
    document.body.appendChild(container);

    cleanup = render(() => <Example onChange={(value) => changes.push(value)} />, container);

    await page.getByRole("button", { name: "Move Oslo" }).click();
    await userEvent.keyboard(" ");
    await userEvent.keyboard("{ArrowUp}");
    await userEvent.keyboard(" ");

    expect(changes).toStrictEqual([["Oslo", "Lisbon", "Kyoto"]]);
  });
});
