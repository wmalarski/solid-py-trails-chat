import { Button } from "@ui/components/ui/button";
import type { Meta, StoryObj } from "storybook-solidjs-vite";

import { Alert, AlertAction, AlertDescription, AlertTitle } from "./alert";

const meta = {
  title: "UI/Alert",
  component: Alert,
} satisfies Meta<typeof Alert>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <Alert>
      <AlertTitle>Trail closure</AlertTitle>
      <AlertDescription>
        The north ridge path is closed for the season. Use the valley route instead.
      </AlertDescription>
    </Alert>
  ),
};

export const Destructive: Story = {
  render: () => (
    <Alert variant="destructive">
      <AlertTitle>Request failed</AlertTitle>
      <AlertDescription>Chat request failed. Check the connection and try again.</AlertDescription>
    </Alert>
  ),
};

export const WithIcon: Story = {
  render: () => (
    <Alert>
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="10" />
        <path d="M12 16v-4M12 8h.01" />
      </svg>
      <AlertTitle>Season note</AlertTitle>
      <AlertDescription>
        Rifugi usually open in mid-June and close in late September.
      </AlertDescription>
    </Alert>
  ),
};

export const WithAction: Story = {
  render: () => (
    <Alert>
      <AlertTitle>Snow above 2,400 m</AlertTitle>
      <AlertDescription>Bring traction; the pass still holds snow.</AlertDescription>
      <AlertAction>
        <Button size="xs" variant="outline">
          Details
        </Button>
      </AlertAction>
    </Alert>
  ),
};
