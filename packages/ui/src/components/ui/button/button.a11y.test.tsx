import { Spinner } from "@ui/components/ui/spinner";
import { expectNoA11yViolations } from "@ui/test/a11y";
import { describe, expect, it } from "vite-plus/test";

import { Button } from "./button";

const variants = ["default", "outline", "secondary", "ghost", "destructive", "link"] as const;
const sizes = ["xs", "sm", "default", "lg"] as const;

const RouteIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="6" cy="19" r="3" />
    <path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15" />
    <circle cx="18" cy="5" r="3" />
  </svg>
);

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
        <RouteIcon />
      </Button>
    ));

    expect(results.passes.map((rule) => rule.id)).toContain("button-name");
  });

  it("keeps its own text as the accessible name", async () => {
    const results = await expectNoA11yViolations(() => (
      <Button>
        <RouteIcon data-icon="inline-start" />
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
