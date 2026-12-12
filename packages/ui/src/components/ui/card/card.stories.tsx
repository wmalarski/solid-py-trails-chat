import { Badge } from "@ui/components/ui/badge";
import { Button } from "@ui/components/ui/button";
import type { Meta, StoryObj } from "storybook-solidjs-vite";

import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "./card";

const meta = {
  title: "UI/Card",
  component: Card,
} satisfies Meta<typeof Card>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <Card class="w-80">
      <CardHeader>
        <CardTitle>Alta Via 1</CardTitle>
        <CardDescription>Dolomites, Italy · 12 days</CardDescription>
      </CardHeader>
      <CardContent>
        <p class="text-muted-foreground">
          A high route between rifugi, with via ferrata sections near the northern end.
        </p>
      </CardContent>
    </Card>
  ),
};

export const Small: Story = {
  render: () => (
    <Card size="sm" class="w-72">
      <CardHeader>
        <CardTitle>Tour du Mont Blanc</CardTitle>
        <CardDescription>France, Italy, Switzerland · 11 days</CardDescription>
      </CardHeader>
      <CardContent>
        <p class="text-muted-foreground">Classic circuit with three border crossings.</p>
      </CardContent>
    </Card>
  ),
};

export const WithAction: Story = {
  render: () => (
    <Card class="w-80">
      <CardHeader>
        <CardTitle>West Highland Way</CardTitle>
        <CardDescription>Scotland · 8 days</CardDescription>
        <CardAction>
          <Badge variant="secondary">Moderate</Badge>
        </CardAction>
      </CardHeader>
      <CardContent>
        <p class="text-muted-foreground">Lowland lochs to the Highlands, mostly on old tracks.</p>
      </CardContent>
    </Card>
  ),
};

export const WithFooter: Story = {
  render: () => (
    <Card class="w-80">
      <CardHeader>
        <CardTitle>Plan a hike</CardTitle>
        <CardDescription>Pick a trail and a season.</CardDescription>
      </CardHeader>
      <CardContent>
        <p class="text-muted-foreground">
          The assistant suggests routes that match your distance and elevation budget.
        </p>
      </CardContent>
      <CardFooter>
        <Button>Start planning</Button>
        <Button variant="ghost" class="ml-auto">
          Later
        </Button>
      </CardFooter>
    </Card>
  ),
};
