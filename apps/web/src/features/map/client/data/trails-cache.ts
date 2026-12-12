import type { TrailCollection } from "~/features/map/trails";
import { parseTrailCollection } from "~/features/map/worker/contract";

/**
 * IndexedDB cache for viewport tiles. Trail data changes slowly, so a week of
 * reuse is safe and avoids re-asking the gateway while panning back over
 * ground the user has already visited.
 */
const TRAIL_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const DB_NAME = "trails-cache";
const DB_VERSION = 1;
const STORE_NAME = "trail-tiles";

type CachedTrailTile = {
  key: string;
  collection: TrailCollection;
  storedAt: number;
};

const isCachedTrailTile = (value: unknown): value is CachedTrailTile => {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  return (
    "key" in value &&
    typeof value.key === "string" &&
    "storedAt" in value &&
    typeof value.storedAt === "number" &&
    "collection" in value
  );
};

let databasePromise: Promise<IDBDatabase | null> | undefined;

/** Opens the cache once; resolves `null` where IndexedDB is missing or blocked. */
const openDatabase = () => {
  if (databasePromise) {
    return databasePromise;
  }

  databasePromise = new Promise<IDBDatabase | null>((resolve) => {
    if (typeof indexedDB === "undefined") {
      resolve(null);
      return;
    }

    let request: IDBOpenDBRequest;

    try {
      request = indexedDB.open(DB_NAME, DB_VERSION);
    } catch {
      resolve(null);
      return;
    }

    request.onupgradeneeded = () => {
      const database = request.result;

      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME, { keyPath: "key" });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
    request.onblocked = () => resolve(null);
  });

  return databasePromise;
};

/** Reads a fresh tile, or `null` when it is missing, stale, or unreadable. */
export const readCachedTrailTile = async (key: string): Promise<TrailCollection | null> => {
  const database = await openDatabase();
  if (!database) {
    return null;
  }

  return new Promise<TrailCollection | null>((resolve) => {
    let transaction: IDBTransaction;

    try {
      transaction = database.transaction(STORE_NAME, "readonly");
    } catch {
      resolve(null);
      return;
    }

    const request = transaction.objectStore(STORE_NAME).get(key);

    request.onsuccess = () => {
      const record: unknown = request.result;

      if (!isCachedTrailTile(record) || Date.now() - record.storedAt > TRAIL_CACHE_TTL_MS) {
        resolve(null);
        return;
      }

      resolve(parseTrailCollection(record.collection));
    };

    request.onerror = () => resolve(null);
    transaction.onabort = () => resolve(null);
  });
};

/** Stores a tile. Cache failures are ignored: the network path still works. */
export const writeCachedTrailTile = async (key: string, collection: TrailCollection) => {
  const database = await openDatabase();
  if (!database) {
    return;
  }

  await new Promise<void>((resolve) => {
    let transaction: IDBTransaction;

    try {
      transaction = database.transaction(STORE_NAME, "readwrite");
    } catch {
      resolve();
      return;
    }

    const record: CachedTrailTile = { key, collection, storedAt: Date.now() };

    transaction.objectStore(STORE_NAME).put(record);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => resolve();
    transaction.onabort = () => resolve();
  });
};
