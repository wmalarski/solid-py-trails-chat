import { expectNoA11yViolations } from "@ui/test/a11y";
import { describe, expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser/context";

import { Separator } from "./separator";

describe("Separator", () => {
  it("has no WCAG violations between text blocks", async () => {
    await expectNoA11yViolations(() => (
      <div>
        <p>Trail conditions</p>
        <Separator />
        <p>Ridge paths are clear, but the north-facing gullies still hold snow.</p>
      </div>
    ));
  });

  it("exposes its orientation to assistive technology", async () => {
    await expectNoA11yViolations(
      () => (
        <div>
          <p>Distance</p>
          <Separator orientation="vertical" />
          <p>Ascent</p>
        </div>
      ),
      {
        ready: async () => {
          await expect
            .element(page.getByRole("separator"))
            .toHaveAttribute("aria-orientation", "vertical");
        },
      },
    );
  });
});
