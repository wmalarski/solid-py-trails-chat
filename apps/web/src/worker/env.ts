/** Bindings available to the public gateway Worker. */
export type Env = {
  ASSETS: Fetcher;
  /** Private Python service; reachable only through this binding. */
  CHAT: Fetcher;
};
