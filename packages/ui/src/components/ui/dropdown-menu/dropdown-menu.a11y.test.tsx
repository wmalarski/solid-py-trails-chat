import { Button } from "@ui/components/ui/button";
import { EllipsisVertical } from "@ui/icons";
import { expectNoA11yViolations } from "@ui/test/a11y";
import { describe, expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser/context";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "./dropdown-menu";

const DropdownMenuExample = () => (
  <DropdownMenu>
    <DropdownMenuTrigger
      render={(triggerProps) => (
        <Button {...triggerProps} size="icon-sm" variant="ghost" aria-label="Route actions" />
      )}
    >
      <EllipsisVertical aria-hidden="true" />
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" class="w-48">
      <DropdownMenuGroup>
        <DropdownMenuLabel>Alta Via 1</DropdownMenuLabel>
        <DropdownMenuItem value="use-in-chat" label="Use in chat" onSelect={() => undefined}>
          Use in chat
        </DropdownMenuItem>
        <DropdownMenuItem value="hide" label="Hide">
          Hide
        </DropdownMenuItem>
      </DropdownMenuGroup>
      <DropdownMenuSub>
        <DropdownMenuSubTrigger>Change folder</DropdownMenuSubTrigger>
        <DropdownMenuSubContent>
          <DropdownMenuRadioGroup value="none">
            <DropdownMenuRadioItem value="none">No folder</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="alpine">Alpine</DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuSubContent>
      </DropdownMenuSub>
      <DropdownMenuSeparator />
      <DropdownMenuItem value="delete" label="Delete" variant="destructive">
        Delete
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
);

describe("DropdownMenu", () => {
  it("has no WCAG violations while closed", async () => {
    const results = await expectNoA11yViolations(() => <DropdownMenuExample />);

    expect(results.passes.map((rule) => rule.id)).toContain("button-name");
  });

  it("has no WCAG violations while open", async () => {
    await expectNoA11yViolations(() => <DropdownMenuExample />, {
      ready: async () => {
        await page.getByRole("button", { name: "Route actions" }).click();
        await expect.element(page.getByRole("menuitem", { name: "Use in chat" })).toBeVisible();
        // Let the open animation settle so axe measures the final opacity.
        await new Promise((resolve) => {
          setTimeout(resolve, 200);
        });
      },
    });
  });

  it("has no WCAG violations with an open submenu", async () => {
    await expectNoA11yViolations(() => <DropdownMenuExample />, {
      ready: async () => {
        await page.getByRole("button", { name: "Route actions" }).click();
        await page.getByRole("menuitem", { name: "Change folder" }).click();
        await expect.element(page.getByRole("menuitemradio", { name: "Alpine" })).toBeVisible();
        // Let the submenu animation settle so axe measures the final opacity.
        await new Promise((resolve) => {
          setTimeout(resolve, 200);
        });
      },
    });
  });

  it("closes the menu after an item is chosen", async () => {
    await expectNoA11yViolations(() => <DropdownMenuExample />, {
      ready: async () => {
        await page.getByRole("button", { name: "Route actions" }).click();
        await page.getByRole("menuitem", { name: "Use in chat" }).click();
        await expect
          .element(page.getByRole("button", { name: "Route actions" }))
          .toHaveAttribute("aria-expanded", "false");
      },
    });
  });
});
