import { expectNoA11yViolations } from "@ui/test/a11y";
import { describe, expect, it } from "vite-plus/test";

import { Button } from "@ui/components/ui/button";
import { Spinner } from "./spinner";

describe("Spinner", () => {
  it("announces that it is loading", async () => {
    const results = await expectNoA11yViolations(() => <Spinner />);

    expect(results.passes.map((rule) => rule.id)).toContain("aria-allowed-attr");
  });

  it("accepts a label that describes the operation", async () => {
    await expectNoA11yViolations(() => <Spinner aria-label="Loading trail data" />);
  });

  it("keeps a loading button named by its text", async () => {
    await expectNoA11yViolations(() => (
      <Button disabled>
        <Spinner data-icon="inline-start" />
        Sending…
      </Button>
    ));
  });

  it("keeps an icon-only loading button named by its aria-label", async () => {
    await expectNoA11yViolations(() => (
      <Button size="icon" aria-label="Sending">
        <Spinner />
      </Button>
    ));
  });
});
