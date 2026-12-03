/**
 * Minimal promise wrapper around IndexedDB (no dependencies).
 *  - "responses": last successful GET response per request, for offline reads
 *  - "outbox":    changes made while offline, replayed in order when back online
 */
const DB_NAME = "yos-tm-offline";
const DB_VERSION = 1;

export type StoreName = "responses" | "outbox";

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new Error("IndexedDB unavailable"));
  }
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains("responses")) db.createObjectStore("responses");
        if (!db.objectStoreNames.contains("outbox")) db.createObjectStore("outbox", { keyPath: "id" });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {
        dbPromise = null;
        reject(req.error);
      };
    });
  }
  return dbPromise;
}

function run<T>(store: StoreName, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(store, mode);
        const req = fn(tx.objectStore(store));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      })
  );
}

export const idb = {
  get<T>(store: StoreName, key: IDBValidKey) {
    return run<T | undefined>(store, "readonly", (s) => s.get(key) as IDBRequest<T | undefined>);
  },
  getAll<T>(store: StoreName) {
    return run<T[]>(store, "readonly", (s) => s.getAll() as IDBRequest<T[]>);
  },
  put(store: StoreName, value: unknown, key?: IDBValidKey) {
    return run(store, "readwrite", (s) => (key === undefined ? s.put(value) : s.put(value, key)));
  },
  delete(store: StoreName, key: IDBValidKey) {
    return run(store, "readwrite", (s) => s.delete(key));
  },
  clear(store: StoreName) {
    return run(store, "readwrite", (s) => s.clear());
  },
};
