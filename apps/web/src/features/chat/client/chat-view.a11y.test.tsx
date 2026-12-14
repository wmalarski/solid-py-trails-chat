import { expectNoA11yViolations } from "@ui/test/a11y";
import { describe, expect, it, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser/context";

import { MapViewProvider } from "~/features/map/client/view/map-view-context";
import type { RoutePlannerClient } from "~/features/route-planner/client/workspace/route-planner-client";
import { RouteWorkspaceProvider } from "~/features/route-planner/client/workspace/route-workspace-context";
import type { RoutePlan } from "~/features/route-planner/worker/contract";
import { createMockRouteGeometry } from "~/features/route-planner/worker/route-planner.mocks";
import { WorkspaceTabProvider } from "~/features/workspace/client/workspace-tab-context";
import { HonoClientContextProvider } from "~/integrations/hono-client/hono-client-context";
import { I18nContextProvider } from "~/integrations/i18n";

import { ChatRouteSelectionProvider } from "./chat-route-selection";
import { ChatView } from "./chat-view";

const reply = "The Alta Via 1 is best from late June to September.";

const route: RoutePlan = {
  id: "route-alta-via-1",
  name: "Alta Via 1",
  folderId: null,
  points: [
    {
      key: "place:peak:101",
      name: "Giewont",
      detail: null,
      kind: "place",
      coordinates: [19.8972, 49.2513],
    },
  ],
  geometry: null,
  done: false,
  visible: true,
  createdAt: "2026-01-01T08:00:00.000Z",
  updatedAt: "2026-01-01T08:00:00.000Z",
};

const client: RoutePlannerClient = {
  list: () => Promise.resolve({ routes: [route], folders: [] }),
  route: (waypoints) => Promise.resolve(createMockRouteGeometry(waypoints)),
  create: () => Promise.resolve(route),
  update: () => Promise.resolve(route),
  remove: () => Promise.resolve(),
  createFolder: () => Promise.reject(new Error("not used")),
  updateFolder: () => Promise.reject(new Error("not used")),
  removeFolder: () => Promise.resolve(),
  setFolderVisibility: () => Promise.resolve([route]),
};

vi.mock("./chat-client", () => ({
  async *streamChatEvents() {
    await Promise.resolve();
    yield { type: "delta", text: reply };
    yield { type: "done" };
  },
}));

const ChatShell = () => (
  <I18nContextProvider>
    <HonoClientContextProvider>
      <RouteWorkspaceProvider client={client}>
        <ChatRouteSelectionProvider>
          <MapViewProvider>
            <WorkspaceTabProvider>
              <main class="mx-auto w-full max-w-2xl p-4">
                <ChatView />
              </main>
            </WorkspaceTabProvider>
          </MapViewProvider>
        </ChatRouteSelectionProvider>
      </RouteWorkspaceProvider>
    </HonoClientContextProvider>
  </I18nContextProvider>
);

describe("ChatView", () => {
  it("has no WCAG violations in the empty state", async () => {
    const results = await expectNoA11yViolations(() => <ChatShell />, {
      ready: async () => {
        await expect
          .element(page.getByText("No messages yet. Ask about a trail to get started."))
          .toBeVisible();
        await expect.element(page.getByLabelText("Message")).toBeInTheDocument();
        await expect
          .element(page.getByRole("combobox", { name: "Route context" }))
          .toBeInTheDocument();
        await expect.element(page.getByRole("button", { name: "Send" })).toBeEnabled();
      },
    });

    expect(results.passes.map((rule) => rule.id)).toContain("label");
  });

  it("has no WCAG violations after a streamed reply", async () => {
    await expectNoA11yViolations(() => <ChatShell />, {
      ready: async () => {
        await page.getByLabelText("Message").fill("When should I hike the Alta Via 1?");
        await page.getByRole("button", { name: "Send" }).click();

        await expect.element(page.getByText(reply)).toBeVisible();
        await expect.element(page.getByRole("button", { name: "Send" })).toBeEnabled();
      },
    });
  });
});
