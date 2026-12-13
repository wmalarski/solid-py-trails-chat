import { expectNoA11yViolations } from "@ui/test/a11y";
import { describe, expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser/context";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./select";

const SelectExample = () => (
  <Select defaultValue="alpine">
    <SelectTrigger aria-label="Folder">
      <SelectValue />
    </SelectTrigger>
    <SelectContent>
      <SelectItem value="alpine">Alpine</SelectItem>
      <SelectItem value="coast">Coast</SelectItem>
      <SelectItem value="desert">Desert</SelectItem>
    </SelectContent>
  </Select>
);

describe("Select", () => {
  it("has no WCAG violations while closed", async () => {
    const results = await expectNoA11yViolations(() => <SelectExample />);

    expect(results.passes.map((rule) => rule.id)).toContain("aria-required-attr");
  });

  it("has no WCAG violations while open", async () => {
    await expectNoA11yViolations(() => <SelectExample />, {
      ready: async () => {
        await page.getByRole("combobox", { name: "Folder" }).click();
        await expect.element(page.getByRole("option", { name: "Alpine" })).toBeVisible();
      },
    });
  });

  it("has no WCAG violations when disabled", async () => {
    await expectNoA11yViolations(() => (
      <Select disabled defaultValue="alpine">
        <SelectTrigger aria-label="Folder">
          <SelectValue />
        </SelectTrigger>
      </Select>
    ));
  });
});
