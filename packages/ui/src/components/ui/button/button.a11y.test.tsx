import { Spinner } from "@ui/components/ui/spinner";
import { Route } from "@ui/icons";
import { expectNoA11yViolations } from "@ui/test/a11y";
import { describe, expect, it } from "vite-plus/test";

import { Button } from "./button";

const variants = ["default", "outline", "secondary", "ghost", "destructive", "link"] as const;
const sizes = ["xs", "sm", "default", "lg"] as const;

describe("Button", () => {
  it.each(variants)("has no WCAG violations in the %s variant", async (variant) => {
    await expectNoA11yViolations(() => <Button variant={variant}>Plan a hike</Button>);
  });

  it.each(sizes)("has no WCAG violations at the %s size", async (size) => {
    await expectNoA11yViolations(() => <Button size={size}>Plan a hike</Button>);
  });

  it("gives an icon-only button a name through aria-label", async () => {
    const results = await expectNoA11yViolations(() => (
      <Button size="icon" aria-label="Open route">
        <Route aria-hidden="true" />
      </Button>
    ));

    expect(results.passes.map((rule) => rule.id)).toContain("button-name");
  });

  it("keeps its own text as the accessible name", async () => {
    const results = await expectNoA11yViolations(() => (
      <Button>
        <Route aria-hidden="true" data-icon="inline-start" />
        Plan a route
      </Button>
    ));

    expect(results.passes.map((rule) => rule.id)).toContain("button-name");
  });

  it("is still accessible while disabled", async () => {
    await expectNoA11yViolations(() => (
      <Button disabled>
        <Spinner data-icon="inline-start" />
        Sending…
      </Button>
    ));
  });

  it("keeps a link rendered through `render` accessible", async () => {
    await expectNoA11yViolations(() => (
      <Button render={(part) => <a href="#trail-guide" {...part} />}>Open the trail guide</Button>
    ));
  });
});
