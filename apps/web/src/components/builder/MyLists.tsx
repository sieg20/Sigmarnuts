'use client';

import { newId } from '@aos/roster';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { deleteList, listAll, putList } from '@/lib/builder/store';
import type { SavedList } from '@/lib/builder/types';

function ago(t: number): string {
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return new Date(t).toLocaleDateString();
}

/** Give every force and selection a fresh id (for copies). */
function reId<T extends { id: string }>(node: T): T {
  const out = { ...node, id: newId() } as T & { forces?: unknown[]; selections?: unknown[] };
  if (Array.isArray(out.forces)) out.forces = out.forces.map((f) => reId(f as { id: string }));
  if (Array.isArray(out.selections))
    out.selections = out.selections.map((s) => reId(s as { id: string }));
  return out;
}

export function MyLists() {
  const [lists, setLists] = useState<SavedList[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = () =>
    listAll()
      .then(setLists)
      .catch((e) => setError(String(e)));

  useEffect(() => {
    void refresh();
  }, []);

  async function duplicate(l: SavedList) {
    const roster = { ...reId(l.roster), name: `${l.roster.name} (copy)` };
    const now = Date.now();
    await putList({ ...l, id: roster.id, roster, createdAt: now, updatedAt: now });
    await refresh();
  }

  async function remove(l: SavedList) {
    if (!confirm(`Delete "${l.roster.name}"? This can't be undone.`)) return;
    await deleteList(l.id);
    await refresh();
  }

  if (error) return <p className="text-[var(--tone-red)]">Couldn't read saved lists: {error}</p>;
  if (!lists) return <p className="text-muted">Loading…</p>;
  if (!lists.length)
    return (
      <div className="rounded-xl border border-dashed border-border p-10 text-center">
        <p className="text-muted">No lists yet.</p>
        <Link
          href="/lists/new"
          className="mt-4 inline-block rounded-md bg-accent px-4 py-2 font-semibold text-accent-contrast"
        >
          Build your first list
        </Link>
      </div>
    );

  return (
    <ul className="grid gap-3 md:grid-cols-2">
      {lists.map((l) => {
        const over = l.summary.limit > 0 && l.summary.points > l.summary.limit;
        return (
          <li
            key={l.id}
            className="flex flex-col rounded-xl border border-border bg-surface hover:border-accent"
          >
            <Link href={`/lists/edit?id=${l.id}`} className="block flex-1 p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="truncate font-display text-lg font-bold">{l.roster.name}</div>
                  <div className="text-sm text-muted">
                    {l.summary.armyName} · {l.summary.battlePack}
                  </div>
                </div>
                <div
                  className={`shrink-0 text-right text-sm font-semibold tabular-nums ${
                    over ? 'text-[var(--tone-red)]' : ''
                  }`}
                >
                  {l.summary.points}
                  {l.summary.limit ? ` / ${l.summary.limit}` : ''} pts
                </div>
              </div>
              <div className="mt-2 flex items-center gap-2 text-xs">
                {l.summary.errors ? (
                  <span className="text-[var(--tone-red)]">
                    {l.summary.errors} problem{l.summary.errors === 1 ? '' : 's'}
                  </span>
                ) : (
                  <span className="text-[var(--tone-green)]">Legal</span>
                )}
                <span className="text-muted">· edited {ago(l.updatedAt)}</span>
              </div>
            </Link>
            <div className="flex justify-end gap-1 border-t border-border px-2 py-1.5 text-sm">
              <button
                type="button"
                onClick={() => duplicate(l)}
                className="rounded px-2 py-1 text-muted hover:bg-surface-2 hover:text-text"
              >
                Duplicate
              </button>
              <button
                type="button"
                onClick={() => remove(l)}
                className="rounded px-2 py-1 text-muted hover:bg-surface-2 hover:text-[var(--tone-red)]"
              >
                Delete
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
