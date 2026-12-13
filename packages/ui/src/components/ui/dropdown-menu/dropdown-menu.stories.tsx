import { Button } from "@ui/components/ui/button";
import { EllipsisVertical } from "@ui/icons";
import type { Meta, StoryObj } from "storybook-solidjs-vite";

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

const DropdownMenuExample = (props: { folder: string }) => (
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
        <DropdownMenuItem value="use-in-chat" label="Use in chat">
          Use in chat
        </DropdownMenuItem>
        <DropdownMenuItem value="hide" label="Hide">
          Hide
        </DropdownMenuItem>
        <DropdownMenuItem value="mark-done" label="Mark done">
          Mark done
        </DropdownMenuItem>
      </DropdownMenuGroup>
      <DropdownMenuSub>
        <DropdownMenuSubTrigger>Change folder</DropdownMenuSubTrigger>
        <DropdownMenuSubContent>
          <DropdownMenuRadioGroup value={props.folder}>
            <DropdownMenuRadioItem value="none">No folder</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="alpine">Alpine</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="coast">Coast</DropdownMenuRadioItem>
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

const meta = {
  title: "UI/DropdownMenu",
  component: DropdownMenuExample,
  args: { folder: "alpine" },
} satisfies Meta<typeof DropdownMenuExample>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
