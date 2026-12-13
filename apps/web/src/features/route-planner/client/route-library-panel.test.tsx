import type { JSX } from "@solidjs/web";
import { render } from "@solidjs/web";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser/context";

import type { RoutePlan } from "~/features/route-planner/worker/contract";
import { I18nContextProvider } from "~/integrations/i18n";

import { RouteLibraryPanel } from "./route-library-panel";
import type { RoutePlannerClient } from "./route-planner-client";
import { RouteWorkspaceProvider } from "./route-workspace-context";

const timestamp = "2026-01-01T08:00:00.000Z";

const route: RoutePlan = {
  id: "route-alta-via-1",
  name: "Alta Via 1",
  folderId: null,
  points: [],
  done: false,
  visible: true,
  createdAt: timestamp,
  updatedAt: timestamp,
};

const client: RoutePlannerClient = {
  list: () => Promise.resolve({ routes: [route], folders: [] }),
  create: () => Promise.resolve(route),
  update: () => Promise.resolve(route),
  remove: () => Promise.resolve(),
  createFolder: () => Promise.reject(new Error("not used")),
  updateFolder: () => Promise.reject(new Error("not used")),
  removeFolder: () => Promise.resolve(),
  setFolderVisibility: () => Promise.resolve([route]),
};

let cleanup: (() => void) | undefined;

const mountLibrary = (view: () => JSX.Element) => {
  const container = document.createElement("div");
  // oxlint-disable-next-line unicorn/prefer-dom-node-append -- HTMLRewriter merges an incompatible append() signature.
  document.body.appendChild(container);

  const dispose = render(view, container);

  cleanup = () => {
    dispose();
    container.remove();
  };
};

afterEach(() => {
  cleanup?.();
  cleanup = undefined;
});

describe("Route library item actions", () => {
  it("hands the saved route to the chat context", async () => {
    const onUseInChat = vi.fn<(route: RoutePlan) => void>();

    mountLibrary(() => (
      <I18nContextProvider>
        <RouteWorkspaceProvider client={client}>
          <RouteLibraryPanel
            onOpenRoute={() => {}}
            onNewRoute={() => {}}
            onUseInChat={onUseInChat}
            isInChatContext={() => false}
          />
        </RouteWorkspaceProvider>
      </I18nContextProvider>
    ));

    await page.getByRole("button", { name: "Use in chat: Alta Via 1" }).click();

    expect(onUseInChat).toHaveBeenCalledWith(route);
  });

  it("hides the action once the route is in the chat context", async () => {
    mountLibrary(() => (
      <I18nContextProvider>
        <RouteWorkspaceProvider client={client}>
          <RouteLibraryPanel
            onOpenRoute={() => {}}
            onNewRoute={() => {}}
            onUseInChat={() => {}}
            isInChatContext={(routeId) => routeId === route.id}
          />
        </RouteWorkspaceProvider>
      </I18nContextProvider>
    ));

    await expect
      .element(page.getByRole("button", { name: "Use in chat: Alta Via 1" }))
      .not.toBeInTheDocument();
    await expect.element(page.getByRole("button", { name: "Edit Alta Via 1" })).toBeVisible();
  });
});
