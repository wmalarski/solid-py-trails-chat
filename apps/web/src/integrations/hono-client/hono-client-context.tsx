import type { Component, ParentProps } from "solid-js";
import { createContext, useContext } from "solid-js";

import type { HonoClient } from "./create-client";
import { createHonoClient } from "./create-client";

const honoClient = createHonoClient();

const HonoClientContext = createContext<HonoClient>(honoClient);

export const useHonoClientContext = () => useContext(HonoClientContext);

export const HonoClientContextProvider: Component<ParentProps> = (props) => (
  <HonoClientContext value={honoClient}>{props.children}</HonoClientContext>
);
