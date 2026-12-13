import type { Meta, StoryObj } from "storybook-solidjs-vite";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "./tabs";

const meta = {
  title: "UI/Tabs",
  component: Tabs,
} satisfies Meta<typeof Tabs>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <Tabs defaultValue="plan" class="w-80">
      <TabsList aria-label="Workspace view">
        <TabsTrigger value="plan">Plan</TabsTrigger>
        <TabsTrigger value="routes">Routes</TabsTrigger>
      </TabsList>
      <TabsContent value="plan">Plan a route and save it.</TabsContent>
      <TabsContent value="routes">Saved routes and folders.</TabsContent>
    </Tabs>
  ),
};

export const Line: Story = {
  render: () => (
    <Tabs defaultValue="plan" class="w-80">
      <TabsList aria-label="Workspace view" variant="line">
        <TabsTrigger value="plan">Plan</TabsTrigger>
        <TabsTrigger value="routes">Routes</TabsTrigger>
      </TabsList>
      <TabsContent value="plan">Plan a route and save it.</TabsContent>
      <TabsContent value="routes">Saved routes and folders.</TabsContent>
    </Tabs>
  ),
};

export const KeepMounted: Story = {
  render: () => (
    <Tabs defaultValue="plan" class="w-80">
      <TabsList aria-label="Workspace view">
        <TabsTrigger value="plan">Plan</TabsTrigger>
        <TabsTrigger value="routes">Routes</TabsTrigger>
      </TabsList>
      <TabsContent value="plan" keepMounted>
        The chat transcript and draft survive a tab switch.
      </TabsContent>
      <TabsContent value="routes" keepMounted>
        The library loads in the background.
      </TabsContent>
    </Tabs>
  ),
};
