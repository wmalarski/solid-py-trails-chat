import type { Accessor, Component, ParentProps } from "solid-js";
import { createContext, createSignal, useContext } from "solid-js";

/** The panels the workspace can show: the chat, the planner, and the library. */
export type WorkspaceTab = "chat" | "planner" | "routes";

type WorkspaceTabContextValue = {
  tab: Accessor<WorkspaceTab>;
  setTab: (tab: WorkspaceTab) => void;
};

const WorkspaceTabContext = createContext<WorkspaceTabContextValue>();

/**
 * Owns the selected workspace tab above the panels, so an action deep in one
 * panel (opening a route, handing it to chat) can switch tabs without every
 * component in between forwarding a callback. `initialTab` seeds the tab once
 * for tests and stories.
 */
export const WorkspaceTabProvider: Component<ParentProps<{ initialTab?: WorkspaceTab }>> = (
  props,
) => {
  const [tab, setTab] = createSignal<WorkspaceTab>(props.initialTab ?? "chat");

  const value: WorkspaceTabContextValue = { tab, setTab };

  return <WorkspaceTabContext value={value}>{props.children}</WorkspaceTabContext>;
};

export const useWorkspaceTab = () => {
  const context = useContext(WorkspaceTabContext);

  if (!context) {
    throw new Error("WorkspaceTabContext not found");
  }

  return context;
};
