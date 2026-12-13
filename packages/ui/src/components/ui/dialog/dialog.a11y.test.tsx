import { Button } from "@ui/components/ui/button";
import { expectNoA11yViolations } from "@ui/test/a11y";
import { describe, expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser/context";

import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "./dialog";

const DialogExample = () => (
  <Dialog>
    <DialogTrigger>Open dialog</DialogTrigger>
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Save route</DialogTitle>
        <DialogDescription>
          Name the route and choose where it belongs in the library.
        </DialogDescription>
      </DialogHeader>
      <p>Dialog body content.</p>
      <DialogFooter>
        <DialogClose render={(partProps) => <Button {...partProps} variant="outline" />}>
          Cancel
        </DialogClose>
      </DialogFooter>
    </DialogContent>
  </Dialog>
);

describe("Dialog", () => {
  it("has no WCAG violations while closed", async () => {
    await expectNoA11yViolations(() => <DialogExample />);
  });

  it("has no WCAG violations while open", async () => {
    await expectNoA11yViolations(() => <DialogExample />, {
      ready: async () => {
        await page.getByRole("button", { name: "Open dialog" }).click();
        await expect.element(page.getByRole("dialog")).toBeVisible();
        // Let the open animation settle so axe measures the final target box.
        await new Promise((resolve) => {
          setTimeout(resolve, 200);
        });
      },
    });
  });
});
