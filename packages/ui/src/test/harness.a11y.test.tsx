import { describe, expect, it } from "vite-plus/test";

import { checkA11y, expectNoA11yViolations, formatA11yReport } from "./a11y";

describe("accessibility test harness", () => {
  it("reports a WCAG rule, criterion, and fix for an unnamed button", async () => {
    const results = await checkA11y(() => <button type="button" />);

    expect(results.violations.map((violation) => violation.id)).toContain("button-name");

    const report = formatA11yReport(results);
    expect(report).toContain("button-name");
    expect(report).toContain("WCAG 4.1.2");
    expect(report).toContain("Level A (WCAG 2.0)");
    expect(report).toContain("Fix any of the following");
  });

  it("passes accessible markup", async () => {
    await expectNoA11yViolations(() => <button type="button">Plan a hike</button>);
  });

  it("checks the WCAG rules by default instead of best-practice rules", async () => {
    // A heading order skip is a best-practice finding, not a WCAG failure.
    const results = await checkA11y(() => (
      <>
        <h1>Trail guide</h1>
        <h3>Season notes</h3>
      </>
    ));

    expect(results.violations.map((violation) => violation.id)).not.toContain("heading-order");
  });
});
