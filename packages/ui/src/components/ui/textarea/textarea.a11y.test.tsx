import { Label } from "@ui/components/ui/label";
import { expectNoA11yViolations } from "@ui/test/a11y";
import { describe, it } from "vite-plus/test";

import { Textarea } from "./textarea";

describe("Textarea", () => {
  it("has no WCAG violations when labelled", async () => {
    await expectNoA11yViolations(() => (
      <div class="grid w-80 gap-2">
        <Label for="route-notes">Route notes</Label>
        <Textarea id="route-notes" placeholder="Anything to remember about this route…" />
      </div>
    ));
  });
});
