import { Button } from "@ui/components/ui/button";
import type { Meta, StoryObj } from "storybook-solidjs-vite";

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

const DialogExample = (props: { open?: boolean }) => (
  <Dialog defaultOpen={props.open}>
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

const meta = {
  title: "UI/Dialog",
  component: DialogExample,
  args: { open: false },
} satisfies Meta<typeof DialogExample>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Open: Story = {
  args: { open: true },
};
