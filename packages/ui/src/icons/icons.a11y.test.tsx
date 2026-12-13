import { expectNoA11yViolations } from "@ui/test/a11y";
import { describe, expect, it } from "vite-plus/test";

import { Mountain, X } from "./index";

const IconExamples = () => (
  <div class="flex items-center gap-3">
    <button type="button" aria-label="Close" class="rounded-md p-2">
      <X aria-hidden="true" />
    </button>
    <span class="flex items-center gap-1 text-sm">
      <Mountain aria-hidden="true" />
      1,200 m
    </span>
  </div>
);

describe("Icons", () => {
  it("keeps decorative icons out of the accessible name", async () => {
    const results = await expectNoA11yViolations(() => <IconExamples />);

    expect(results.passes.map((rule) => rule.id)).toContain("button-name");
  });
});
