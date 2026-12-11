import { expectNoA11yViolations } from "@ui/test/a11y";
import { describe, it } from "vite-plus/test";

import { Input } from "./input";
import { Label } from "@ui/components/ui/label";

describe("Input", () => {
  it("has no WCAG violations when labelled with a `for`/`id` pair", async () => {
    await expectNoA11yViolations(() => (
      <div class="grid gap-2">
        <Label for="trail-name">Trail name</Label>
        <Input id="trail-name" placeholder="Alta Via 1" />
      </div>
    ));
  });

  it("has no WCAG violations with a direct aria-label", async () => {
    await expectNoA11yViolations(() => (
      <Input aria-label="Search trails" placeholder="Search trails…" />
    ));
  });

  it("exposes an invalid state and its error message", async () => {
    await expectNoA11yViolations(() => (
      <div class="grid gap-2">
        <Label for="distance">Distance</Label>
        <Input
          id="distance"
          value="not a number"
          aria-invalid="true"
          aria-describedby="distance-error"
          readonly
        />
        <p id="distance-error">Enter the distance in kilometres.</p>
      </div>
    ));
  });

  it("keeps a disabled input labelled", async () => {
    await expectNoA11yViolations(() => (
      <div class="grid gap-2">
        <Label for="locked-draft">Draft</Label>
        <Input id="locked-draft" value="Locked while sending" disabled readonly />
      </div>
    ));
  });

  it("labels a file input", async () => {
    await expectNoA11yViolations(() => (
      <div class="grid gap-2">
        <Label for="gpx">GPX track</Label>
        <Input id="gpx" type="file" />
      </div>
    ));
  });
});
