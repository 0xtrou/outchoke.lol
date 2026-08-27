/**
 * Minimal promise wrapper over IndexedDB as a key/value cache. Zero deps,
 * fails silent-and-open: private mode / blocked storage degrades FastQuery
 * to its in-memory tier with zero behavioral change.
 */

const DB_NAME = "outchoke-fastquery";
const DB_VERSION = 1;
const STORE = "kv";

let dbPromise: Promise<IDBDatabase | null> | null = null;

function open(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || typeof indexedDB === "undefined") {
    return Promise.resolve(null);
  }
  dbPromise ??= new Promise((resolve) => {
    let req: IDBOpenDBRequest;
    try {
      req = indexedDB.open(DB_NAME, DB_VERSION);
    } catch {
      resolve(null);
      return;
    }
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
    };
    req.onsuccess = () => {
      const db = req.result;
      // A later app version can bump DB_VERSION; stale connections die quietly.
      db.onversionchange = () => db.close();
      resolve(db);
    };
    req.onerror = () => resolve(null);
    req.onblocked = () => resolve(null);
  });
  return dbPromise;
}

function tx<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  return open().then(
    (db) =>
      new Promise<T | null>((resolve) => {
        if (!db) return resolve(null);
        try {
          const t = db.transaction(STORE, mode);
          const req = run(t.objectStore(STORE));
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => resolve(null);
        } catch {
          resolve(null);
        }
      })
  );
}

export const idb = {
  get<T>(key: string): Promise<T | null> {
    return tx<T>("readonly", (s) => s.get(key) as IDBRequest<T>);
  },
  set(key: string, value: unknown): Promise<unknown> {
    return tx("readwrite", (s) => s.put(value, key));
  },
  /** Batched write — ONE transaction for many keys (FastQuery flush uses
   *  this so coalesced windows cost a single disk round-trip). */
  setMany(entries: Array<[string, unknown]>): Promise<void> {
    return open().then(
      (db) =>
        new Promise<void>((resolve) => {
          if (!db || !entries.length) return resolve();
          try {
            const t = db.transaction(STORE, "readwrite");
            const store = t.objectStore(STORE);
            for (const [k, v] of entries) store.put(v, k);
            t.oncomplete = () => resolve();
            t.onerror = () => resolve();
            t.onabort = () => resolve();
          } catch {
            resolve();
          }
        })
    );
  },
  del(key: string): Promise<unknown> {
    return tx("readwrite", (s) => s.delete(key));
  },
};
