import { expectNoA11yViolations } from "@ui/test/a11y";
import { describe, expect, it } from "vite-plus/test";

import { Badge } from "./badge";

const variants = ["default", "secondary", "destructive", "outline", "ghost", "link"] as const;

const AscentIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="m8 3 4 8 5-5 5 15H2L8 3z" />
  </svg>
);

describe("Badge", () => {
  it.each(variants)("has no WCAG violations in the %s variant", async (variant) => {
    await expectNoA11yViolations(() => <Badge variant={variant}>Moderate</Badge>);
  });

  it("keeps an icon decorative beside the text", async () => {
    await expectNoA11yViolations(() => (
      <Badge variant="secondary">
        <AscentIcon />
        1,200 m
      </Badge>
    ));
  });

  it("is accessible when rendered as a link", async () => {
    const results = await expectNoA11yViolations(() => (
      <Badge as="a" href="#difficulty">
        Hard
      </Badge>
    ));

    expect(results.passes.map((rule) => rule.id)).toContain("link-name");
  });
});
