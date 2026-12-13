import { Button } from "@ui/components/ui/button";
import { expectNoA11yViolations } from "@ui/test/a11y";
import { describe, expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser/context";

import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "./collapsible";

const CollapsibleExample = (props: { defaultOpen?: boolean }) => (
  <Collapsible defaultOpen={props.defaultOpen} class="w-80 gap-2">
    <CollapsibleTrigger
      render={(triggerProps) => (
        <Button {...triggerProps} variant="ghost" size="sm" class="w-full justify-between" />
      )}
    >
      Route context
    </CollapsibleTrigger>
    <CollapsibleContent class="rounded-lg border p-3 text-sm">
      <p>Alta Via 1</p>
    </CollapsibleContent>
  </Collapsible>
);

describe("Collapsible", () => {
  it("has no WCAG violations while closed", async () => {
    const results = await expectNoA11yViolations(() => <CollapsibleExample />);

    expect(results.passes.map((rule) => rule.id)).toContain("button-name");
  });

  it("has no WCAG violations while open", async () => {
    const results = await expectNoA11yViolations(() => <CollapsibleExample defaultOpen />);

    expect(results.passes.map((rule) => rule.id)).toContain("aria-allowed-attr");
  });

  it("toggles the panel from its trigger", async () => {
    await expectNoA11yViolations(() => <CollapsibleExample defaultOpen />, {
      ready: async () => {
        await page.getByRole("button", { name: "Route context" }).click();
        await expect.element(page.getByText("Alta Via 1")).not.toBeInTheDocument();
        await expect
          .element(page.getByRole("button", { name: "Route context" }))
          .toHaveAttribute("aria-expanded", "false");
      },
    });
  });
});
