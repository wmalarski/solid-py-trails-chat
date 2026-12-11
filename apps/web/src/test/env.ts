/**
 * Builds the Worker bindings a gateway test needs.
 *
 * The deployed Worker always receives `API_RATE_LIMITER` from
 * `wrangler.jsonc`; the Node test runtime does not, so tests allow every
 * request through unless a case overrides the binding to exercise a 429.
 */
export const createTestEnv = (overrides: Record<string, unknown> = {}): Env =>
  ({
    API_RATE_LIMITER: {
      limit: () => ({ success: true }),
    },
    ...overrides,
  }) as unknown as Env;
