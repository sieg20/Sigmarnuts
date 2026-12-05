/**
 * Saved lists in IndexedDB (keyed by list id). Lists stay on this device; export/import moves
 * them between devices.
 */
import { run } from '../idb';
import type { SavedList } from './types';

export async function listAll(): Promise<SavedList[]> {
  const all = await run<SavedList[]>('lists', 'readonly', (s) => s.getAll());
  return all.sort((a, b) => b.updatedAt - a.updatedAt);
}

export const getList = (id: string) =>
  run<SavedList | undefined>(
    'lists',
    'readonly',
    (s) => s.get(id) as IDBRequest<SavedList | undefined>,
  );

export const putList = (list: SavedList) =>
  run('lists', 'readwrite', (s) => s.put(list)).then(() => {});

export const deleteList = (id: string) =>
  run('lists', 'readwrite', (s) => s.delete(id)).then(() => {});
