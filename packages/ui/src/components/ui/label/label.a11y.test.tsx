import { Input } from "@ui/components/ui/input";
import { expectNoA11yViolations } from "@ui/test/a11y";
import { describe, expect, it } from "vite-plus/test";

import { Label } from "./label";

describe("Label", () => {
  it("names the input it points at", async () => {
    const results = await expectNoA11yViolations(() => (
      <div class="grid gap-2">
        <Label for="message">Message</Label>
        <Input id="message" placeholder="Ask about a trail…" />
      </div>
    ));

    expect(results.passes.map((rule) => rule.id)).toContain("label");
  });

  it("stays accessible when it wraps the input", async () => {
    await expectNoA11yViolations(() => (
      <Label>
        Message
        <Input placeholder="Ask about a trail…" />
      </Label>
    ));
  });
});
