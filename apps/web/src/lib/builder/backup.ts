/**
 * Backups of every saved list as one JSON file, to move lists between devices or keep a copy.
 * Restoring adds lists that aren't here and replaces older copies of ones that are; a list
 * edited on this device since the backup is left alone.
 */
import type { SavedList } from './types';

const FORMAT = 'realmforge-lists';

export function toBackup(lists: SavedList[], now = new Date()): string {
  return JSON.stringify(
    { format: FORMAT, version: 1, exportedAt: now.toISOString(), lists },
    null,
    1,
  );
}

export function backupFileName(now = new Date()): string {
  return `realmforge-lists-${now.toISOString().slice(0, 10)}.json`;
}

const isList = (x: unknown): x is SavedList => {
  const l = x as SavedList;
  return (
    !!l &&
    typeof l.id === 'string' &&
    typeof l.updatedAt === 'number' &&
    !!l.roster &&
    Array.isArray(l.roster.forces) &&
    !!l.summary
  );
};

/** The lists in a backup file. Throws with a readable message if it isn't one. */
export function readBackup(text: string): SavedList[] {
  let data: { format?: string; lists?: unknown[] };
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("That file isn't a list backup (it isn't JSON).");
  }
  if (data?.format !== FORMAT || !Array.isArray(data.lists))
    throw new Error("That file isn't a list backup from this app.");
  const lists = data.lists.filter(isList);
  if (lists.length !== data.lists.length)
    throw new Error('Some lists in that backup are damaged; nothing was restored.');
  return lists;
}

/** Which backed-up lists to write, given what's on this device. */
export function planRestore(
  incoming: SavedList[],
  existing: SavedList[],
): { write: SavedList[]; added: number; updated: number; skipped: number } {
  const have = new Map(existing.map((l) => [l.id, l]));
  const write: SavedList[] = [];
  let added = 0;
  let updated = 0;
  let skipped = 0;
  for (const l of incoming) {
    const mine = have.get(l.id);
    if (!mine) {
      write.push(l);
      added++;
    } else if (l.updatedAt > mine.updatedAt) {
      write.push(l);
      updated++;
    } else skipped++;
  }
  return { write, added, updated, skipped };
}
