import type { Meta, StoryObj } from "storybook-solidjs-vite";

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

const AlertDialogExample = (props: { open?: boolean }) => (
  <AlertDialog defaultOpen={props.open}>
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

const meta = {
  title: "UI/Alert Dialog",
  component: AlertDialogExample,
  args: { open: false },
} satisfies Meta<typeof AlertDialogExample>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Open: Story = {
  args: { open: true },
};
