import { Label } from "@ui/components/ui/label";
import { expectNoA11yViolations } from "@ui/test/a11y";
import { describe, it } from "vite-plus/test";

import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "./input-group";

describe("InputGroup", () => {
  it("has no WCAG violations with a labelled input and an addon", async () => {
    await expectNoA11yViolations(() => (
      <div class="grid w-80 gap-2">
        <Label for="route-distance">Route distance</Label>
        <InputGroup>
          <InputGroupInput id="route-distance" placeholder="12.5" />
          <InputGroupAddon align="inline-end">
            <InputGroupText>km</InputGroupText>
          </InputGroupAddon>
        </InputGroup>
      </div>
    ));
  });
});
