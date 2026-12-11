/**
 * Generic Cloudflare edge-cache storage. It knows nothing about the data it
 * stores, so any Worker route can reuse it with its own namespaced keys.
 */

export type EdgeCacheWaitUntil = (promise: Promise<unknown>) => void;

type EdgeCacheKeyParams = Record<string, number | string>;

export type EdgeCacheOptions = {
  /** Namespace for this dataset's keys, e.g. `https://trails-cache.internal`. */
  origin: string;
  /** Bump to invalidate every key produced by this cache. */
  version: string;
};

export type EdgeCache = {
  key: (path: string, params?: EdgeCacheKeyParams) => string;
  match: (key: string) => Promise<Response | undefined>;
  put: (key: string, response: Response, waitUntil?: EdgeCacheWaitUntil) => void;
};

/** `caches.default` exists in Workers, but not in every local/test runtime. */
const edgeCache = typeof caches === "undefined" ? undefined : caches.default;

const matchEdgeCache = async (key: string): Promise<Response | undefined> => {
  if (!edgeCache) {
    return undefined;
  }

  return edgeCache.match(new Request(key));
};

const putEdgeCache = (key: string, response: Response, waitUntil?: EdgeCacheWaitUntil) => {
  if (!edgeCache) {
    return;
  }

  const request = new Request(key);

  const store = () => edgeCache.put(request, response.clone()).catch(() => {});

  try {
    if (waitUntil) {
      waitUntil(store());
    } else {
      void store();
    }
  } catch {
    void store();
  }
};

/** Creates a namespaced edge cache; keys are stable and versioned per dataset. */
export const createEdgeCache = ({ origin, version }: EdgeCacheOptions): EdgeCache => ({
  key: (path, params = {}) => {
    const search = new URLSearchParams();

    for (const [name, value] of Object.entries(params)) {
      search.set(name, String(value));
    }

    search.set("v", version);

    return `${origin}${path}?${search.toString()}`;
  },
  match: matchEdgeCache,
  put: putEdgeCache,
});
