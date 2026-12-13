import type { Accessor, Component, ParentProps } from "solid-js";
import { createContext, createSignal, useContext } from "solid-js";

import type { RoutePlan } from "~/features/route-planner/worker/contract";

/** The saved routes the next chat question carries, kept as snapshots. */
type ChatRouteSelection = {
  selected: Accessor<RoutePlan[]>;
  setSelected: (routes: RoutePlan[]) => void;
  /** Adds a route from elsewhere in the workspace, replacing an older snapshot. */
  addRoute: (route: RoutePlan) => void;
};

const ChatRouteSelectionContext = createContext<ChatRouteSelection>();

/**
 * Keeps the chat's route context beside the transcript, outside the chat tab,
 * so another panel can hand a saved route to the next question. `initialSelected`
 * seeds the selection once for tests and stories.
 */
export const ChatRouteSelectionProvider: Component<
  ParentProps<{ initialSelected?: RoutePlan[] }>
> = (props) => {
  const [selected, setSelected] = createSignal<RoutePlan[]>(props.initialSelected ?? []);

  const addRoute = (route: RoutePlan) => {
    setSelected((current) =>
      current.some((candidate) => candidate.id === route.id)
        ? current.map((candidate) => (candidate.id === route.id ? route : candidate))
        : [...current, route],
    );
  };

  const value: ChatRouteSelection = { selected, setSelected, addRoute };

  return <ChatRouteSelectionContext value={value}>{props.children}</ChatRouteSelectionContext>;
};

export const useChatRouteSelection = () => {
  const context = useContext(ChatRouteSelectionContext);

  if (!context) {
    throw new Error("ChatRouteSelectionContext not found");
  }

  return context;
};
