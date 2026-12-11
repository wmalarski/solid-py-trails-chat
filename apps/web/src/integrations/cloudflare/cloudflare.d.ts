/**
 * The Workers runtime exposes `caches.default`, but the DOM lib's version of
 * `CacheStorage` does not. The property comes from Wrangler's generated runtime
 * types; this merge makes it visible while the app also compiles against DOM.
 */
interface CacheStorage {
  readonly default: Cache;
}
