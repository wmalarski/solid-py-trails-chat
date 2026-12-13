import { expectNoA11yViolations } from "@ui/test/a11y";
import { describe, expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser/context";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "./tabs";

const TabsExample = () => (
  <Tabs defaultValue="plan">
    <TabsList aria-label="Workspace view">
      <TabsTrigger value="plan">Plan</TabsTrigger>
      <TabsTrigger value="routes">Routes</TabsTrigger>
    </TabsList>
    <TabsContent value="plan">Plan a route and save it.</TabsContent>
    <TabsContent value="routes">Saved routes and folders.</TabsContent>
  </Tabs>
);

describe("Tabs", () => {
  it("has no WCAG violations", async () => {
    const results = await expectNoA11yViolations(() => <TabsExample />);

    expect(results.passes.map((rule) => rule.id)).toContain("aria-required-children");
  });

  it("keeps a hidden panel mounted without violations", async () => {
    await expectNoA11yViolations(
      () => (
        <Tabs defaultValue="plan">
          <TabsList aria-label="Workspace view">
            <TabsTrigger value="plan">Plan</TabsTrigger>
            <TabsTrigger value="routes">Routes</TabsTrigger>
          </TabsList>
          <TabsContent value="plan" keepMounted>
            Plan a route and save it.
          </TabsContent>
          <TabsContent value="routes" keepMounted>
            Saved routes and folders.
          </TabsContent>
        </Tabs>
      ),
      {
        ready: async () => {
          await expect.element(page.getByRole("tab", { name: "Routes" })).toBeVisible();
        },
      },
    );
  });
});
