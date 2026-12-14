import type { JSX } from "@solidjs/web";
import { expectNoA11yViolations } from "@ui/test/a11y";
import { describe, expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser/context";

import { I18nContextProvider } from "~/integrations/i18n";

import {
  TrailMapFooter,
  TrailMapHeader,
  TrailMapLegend,
  TrailMapStatus,
  TrailMapTrailStatus,
} from "./trail-map-ui";

const MapPane = (props: { children: JSX.Element }) => (
  <I18nContextProvider>
    <div class="relative h-96 w-full">
      <div class="flex h-full w-full flex-col gap-2">{props.children}</div>
    </div>
  </I18nContextProvider>
);

describe("Trail map UI", () => {
  it("has no WCAG violations in the header", async () => {
    await expectNoA11yViolations(() => (
      <MapPane>
        <TrailMapHeader />
      </MapPane>
    ));
  });

  it("has no WCAG violations while the map loads", async () => {
    await expectNoA11yViolations(
      () => (
        <MapPane>
          <TrailMapStatus status="loading" />
        </MapPane>
      ),
      {
        ready: async () => {
          await expect.element(page.getByRole("status")).toBeVisible();
        },
      },
    );
  });

  it("has no WCAG violations when the map fails", async () => {
    await expectNoA11yViolations(
      () => (
        <MapPane>
          <TrailMapStatus status="error" />
        </MapPane>
      ),
      {
        ready: async () => {
          await expect.element(page.getByRole("alert")).toMatchTextContent("Map unavailable");
        },
      },
    );
  });

  it("has no WCAG violations while trails load", async () => {
    await expectNoA11yViolations(
      () => (
        <MapPane>
          <TrailMapTrailStatus status="loading" routeCount={0} />
        </MapPane>
      ),
      {
        ready: async () => {
          await expect.element(page.getByText("Loading trails…")).toBeVisible();
        },
      },
    );
  });

  it("has no WCAG violations when trails fail", async () => {
    await expectNoA11yViolations(() => (
      <MapPane>
        <TrailMapTrailStatus status="error" routeCount={0} />
      </MapPane>
    ));
  });

  it("has no WCAG violations in the map legend", async () => {
    await expectNoA11yViolations(
      () => (
        <MapPane>
          <TrailMapLegend routeCount={3} />
        </MapPane>
      ),
      {
        ready: async () => {
          await expect.element(page.getByText("Marked routes: 3")).toBeVisible();
          await expect.element(page.getByRole("listitem", { name: "Red" })).toBeVisible();
          await expect
            .element(page.getByRole("listitem", { name: "Trail start/end" }))
            .toBeVisible();
        },
      },
    );
  });

  it("collapses and expands the legend", async () => {
    await expectNoA11yViolations(
      () => (
        <MapPane>
          <TrailMapLegend routeCount={3} />
        </MapPane>
      ),
      {
        ready: async () => {
          const trigger = page.getByRole("button", { name: "Route marking" });
          await expect.element(page.getByText("Marked routes: 3")).toBeVisible();
          await trigger.click();
          await expect.element(page.getByText("Marked routes: 3")).not.toBeInTheDocument();
          await expect.element(trigger).toHaveAttribute("aria-expanded", "false");
          await trigger.click();
          await expect.element(page.getByText("Marked routes: 3")).toBeVisible();
          await expect.element(trigger).toHaveAttribute("aria-expanded", "true");
        },
      },
    );
  });

  it("has no WCAG violations in the attribution footer", async () => {
    await expectNoA11yViolations(() => (
      <MapPane>
        <TrailMapFooter />
      </MapPane>
    ));
  });
});
