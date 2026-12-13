import { expectNoA11yViolations } from "@ui/test/a11y";
import { describe, expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser/context";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "./alert-dialog";

const AlertDialogExample = () => (
  <AlertDialog>
    <AlertDialogTrigger>Delete route</AlertDialogTrigger>
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>Delete this route?</AlertDialogTitle>
        <AlertDialogDescription>
          “Alta Via 1” will be permanently deleted. This cannot be undone.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>Cancel</AlertDialogCancel>
        <AlertDialogAction variant="destructive">Delete</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
);

describe("AlertDialog", () => {
  it("has no WCAG violations while closed", async () => {
    await expectNoA11yViolations(() => <AlertDialogExample />);
  });

  it("has no WCAG violations while open", async () => {
    await expectNoA11yViolations(() => <AlertDialogExample />, {
      ready: async () => {
        await page.getByRole("button", { name: "Delete route" }).click();
        await expect.element(page.getByRole("alertdialog")).toBeVisible();
        // Let the open animation settle so axe measures the final target box.
        await new Promise((resolve) => {
          setTimeout(resolve, 200);
        });
      },
    });
  });
});
