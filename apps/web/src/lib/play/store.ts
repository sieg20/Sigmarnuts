/** Games in IndexedDB (keyed by game id), on this device only. */
import { run } from '../idb';
import type { SavedGame } from './types';

export async function allGames(): Promise<SavedGame[]> {
  const all = await run<SavedGame[]>('games', 'readonly', (s) => s.getAll());
  return all.sort((a, b) => b.updatedAt - a.updatedAt);
}

export const getGame = (id: string) =>
  run<SavedGame | undefined>(
    'games',
    'readonly',
    (s) => s.get(id) as IDBRequest<SavedGame | undefined>,
  );

export const putGame = (game: SavedGame) =>
  run('games', 'readwrite', (s) => s.put(game)).then(() => {});

export const deleteGame = (id: string) =>
  run('games', 'readwrite', (s) => s.delete(id)).then(() => {});
