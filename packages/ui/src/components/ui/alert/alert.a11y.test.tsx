import { Button } from "@ui/components/ui/button";
import { CircleAlert } from "@ui/icons";
import { expectNoA11yViolations } from "@ui/test/a11y";
import { describe, expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser/context";

import { Alert, AlertAction, AlertDescription, AlertTitle } from "./alert";

describe("Alert", () => {
  it("announces a titled message", async () => {
    await expectNoA11yViolations(
      () => (
        <Alert>
          <AlertTitle>Trail closure</AlertTitle>
          <AlertDescription>
            The north ridge path is closed for the season. Use the valley route instead.
          </AlertDescription>
        </Alert>
      ),
      {
        ready: async () => {
          await expect.element(page.getByRole("alert")).toBeInTheDocument();
        },
      },
    );
  });

  it("announces the destructive variant", async () => {
    await expectNoA11yViolations(() => (
      <Alert variant="destructive">
        <AlertTitle>Request failed</AlertTitle>
        <AlertDescription>Check the connection and try again.</AlertDescription>
      </Alert>
    ));
  });

  it("keeps the icon decorative and the title in the accessible tree", async () => {
    await expectNoA11yViolations(() => (
      <Alert>
        <CircleAlert aria-hidden="true" />
        <AlertTitle>Season note</AlertTitle>
        <AlertDescription>Rifugi usually open in mid-June.</AlertDescription>
      </Alert>
    ));
  });

  it("keeps an action button accessible", async () => {
    await expectNoA11yViolations(() => (
      <Alert>
        <AlertTitle>Snow above 2,400 m</AlertTitle>
        <AlertDescription>Bring traction; the pass still holds snow.</AlertDescription>
        <AlertAction>
          <Button size="xs" variant="outline">
            Details
          </Button>
        </AlertAction>
      </Alert>
    ));
  });
});
