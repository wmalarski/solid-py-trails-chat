import type { JSX } from "@solidjs/web";
import { expectNoA11yViolations } from "@ui/test/a11y";
import { describe, expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser/context";

import { I18nContextProvider } from "~/integrations/i18n";

import { RoutePlannerProvider } from "./route-planner-context";
import type { NewRoutePoint } from "./route-planner-model";
import { RoutePlannerPanel } from "./route-planner-panel";

const points: NewRoutePoint[] = [
  {
    key: "place:mountain_peak:101",
    name: "Giewont",
    detail: "Mountain peak · 1894 m",
    kind: "place",
    coordinates: [19.8972, 49.2513],
  },
  {
    key: "custom:19.95000,49.22000",
    name: "Point on map",
    detail: "49.22000° N, 19.95000° E",
    kind: "custom",
    coordinates: [19.95, 49.22],
  },
];

const Panel = (props: { children?: JSX.Element }) => (
  <I18nContextProvider>
    <div class="w-[32rem] max-w-full">{props.children}</div>
  </I18nContextProvider>
);

describe("Route planner panel", () => {
  it("has no WCAG violations in the empty state", async () => {
    await expectNoA11yViolations(() => (
      <Panel>
        <RoutePlannerProvider>
          <RoutePlannerPanel />
        </RoutePlannerProvider>
      </Panel>
    ));
  });

  it("has no WCAG violations with route points", async () => {
    await expectNoA11yViolations(
      () => (
        <Panel>
          <RoutePlannerProvider sourcePoints={points}>
            <RoutePlannerPanel />
          </RoutePlannerProvider>
        </Panel>
      ),
      {
        ready: async () => {
          await expect.element(page.getByRole("button", { name: "Remove Giewont" })).toBeVisible();
        },
      },
    );
  });
});
