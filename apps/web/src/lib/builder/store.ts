/**
 * Saved lists in IndexedDB (one object store, keyed by list id). Lists stay on this device;
 * export/import moves them between devices.
 */
import type { SavedList } from './types';

const DB = 'realmforge';
const STORE = 'lists';

let dbPromise: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(STORE, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error);
    };
  });
  return dbPromise;
}

function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const req = fn(tx.objectStore(STORE));
        tx.oncomplete = () => resolve(req.result);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      }),
  );
}

export async function listAll(): Promise<SavedList[]> {
  const all = await run<SavedList[]>('readonly', (s) => s.getAll());
  return all.sort((a, b) => b.updatedAt - a.updatedAt);
}

export const getList = (id: string) =>
  run<SavedList | undefined>('readonly', (s) => s.get(id) as IDBRequest<SavedList | undefined>);

export const putList = (list: SavedList) => run('readwrite', (s) => s.put(list)).then(() => {});

export const deleteList = (id: string) => run('readwrite', (s) => s.delete(id)).then(() => {});
