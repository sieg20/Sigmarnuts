'use client';

import { newId } from '@aos/roster';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { backupFileName, planRestore, readBackup, toBackup } from '@/lib/builder/backup';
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
      <div className="space-y-6">
        <div className="rounded-xl border border-dashed border-border p-10 text-center">
          <p className="text-muted">No lists yet.</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Link
              href="/lists/new"
              className="inline-block rounded-md bg-accent px-4 py-2 font-semibold text-accent-contrast"
            >
              Build your first list
            </Link>
            <Link
              href="/lists/import"
              className="inline-block rounded-md border border-border px-4 py-2 font-semibold hover:bg-surface-2"
            >
              Import a list
            </Link>
          </div>
        </div>
        <Backups lists={lists} onRestored={refresh} />
      </div>
    );

  return (
    <div className="space-y-6">
      <ListGrid lists={lists} duplicate={duplicate} remove={remove} />
      <Backups lists={lists} onRestored={refresh} />
    </div>
  );
}

/** Back up every list to a file, or restore from one (moving lists between devices). */
function Backups({ lists, onRestored }: { lists: SavedList[]; onRestored: () => void }) {
  const [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null);

  const download = () => {
    const url = URL.createObjectURL(new Blob([toBackup(lists)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = backupFileName();
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMessage({ text: `Saved ${lists.length} list${lists.length === 1 ? '' : 's'} to a file.` });
  };

  const restore = async (file: File | undefined) => {
    if (!file) return;
    try {
      const plan = planRestore(readBackup(await file.text()), await listAll());
      for (const l of plan.write) await putList(l);
      onRestored();
      const parts = [
        plan.added && `${plan.added} added`,
        plan.updated && `${plan.updated} updated`,
        plan.skipped && `${plan.skipped} already up to date`,
      ].filter(Boolean);
      setMessage({ text: `Restored: ${parts.join(', ') || 'nothing in the file'}.` });
    } catch (e) {
      setMessage({ text: e instanceof Error ? e.message : String(e), bad: true });
    }
  };

  const btn = 'rounded-md border border-border px-3 py-1.5 text-sm hover:bg-surface-2';
  return (
    <section className="rounded-xl border border-border bg-surface p-4">
      <h2 className="font-semibold">Backups</h2>
      <p className="mb-3 text-sm text-muted">
        Lists are saved in this browser only. Back them up to a file to keep a copy or move them to
        another device.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={btn} disabled={!lists.length} onClick={download}>
          Back up all lists
        </button>
        <label className={`${btn} cursor-pointer`}>
          Restore from a backup…
          <input
            type="file"
            accept="application/json,.json"
            className="sr-only"
            onChange={(e) => {
              void restore(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </label>
      </div>
      {message && (
        <p
          role="status"
          className={`mt-2 text-sm ${message.bad ? 'text-[var(--tone-red)]' : 'text-muted'}`}
        >
          {message.text}
        </p>
      )}
    </section>
  );
}

function ListGrid({
  lists,
  duplicate,
  remove,
}: {
  lists: SavedList[];
  duplicate: (l: SavedList) => void;
  remove: (l: SavedList) => void;
}) {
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
              <Link
                href={`/play/new?list=${l.id}`}
                className="mr-auto rounded px-2 py-1 font-semibold text-link hover:bg-surface-2"
              >
                Play
              </Link>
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
