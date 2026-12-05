'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { replay, roundLabel, total } from '@/lib/play/game';
import { allGames, deleteGame } from '@/lib/play/store';
import type { SavedGame } from '@/lib/play/types';

/** " vs Sam (Skaven)", " vs Skaven", " vs Sam" or nothing. */
function vs({ setup }: SavedGame) {
  const army = setup.opponentList?.armyName;
  if (setup.opponentName) return ` vs ${setup.opponentName}${army ? ` (${army})` : ''}`;
  return army ? ` vs ${army}` : '';
}

/** `/play`: games on this device, in progress first. */
export function PlayHome() {
  const [games, setGames] = useState<SavedGame[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    allGames()
      .then(setGames)
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  if (error) return <p className="text-[var(--tone-red)]">Couldn't read your games: {error}</p>;
  if (!games) return <p className="text-muted">Loading games…</p>;
  if (!games.length)
    return (
      <div className="rounded-xl border border-dashed border-border p-8 text-center">
        <p className="text-muted">No games yet.</p>
        <Link href="/play/new" className="mt-2 inline-block font-semibold text-link underline">
          Start a game with one of your lists
        </Link>
      </div>
    );

  const rows = games
    .map((g) => ({ g, s: replay(g.setup, g.events) }))
    .sort((a, b) => Number(a.s.over) - Number(b.s.over) || b.g.updatedAt - a.g.updatedAt);

  async function remove(g: SavedGame) {
    if (!window.confirm(`Delete the game with "${g.setup.list.name}"? This can't be undone.`))
      return;
    await deleteGame(g.id);
    setGames((list) => list?.filter((x) => x.id !== g.id) ?? null);
  }

  return (
    <ul className="grid gap-3 md:grid-cols-2">
      {rows.map(({ g, s }) => (
        <li
          key={g.id}
          className="flex flex-col rounded-xl border border-border bg-surface hover:border-accent"
        >
          <Link href={`/play/game?id=${g.id}`} className="block flex-1 p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="truncate font-display text-lg font-bold">{g.setup.list.name}</div>
                <div className="text-sm text-muted">
                  {g.setup.list.armyName}
                  {vs(g)}
                </div>
              </div>
              <div className="shrink-0 text-right font-display text-xl font-bold tabular-nums">
                {total(s, 'me')} : {total(s, 'opponent')}
              </div>
            </div>
            <div className="mt-2 text-xs text-muted">
              {s.over ? 'Finished' : roundLabel(s)} ·{' '}
              {new Date(g.updatedAt).toLocaleDateString(undefined, {
                day: 'numeric',
                month: 'short',
              })}
            </div>
          </Link>
          <div className="flex justify-end border-t border-border px-2 py-1.5 text-sm">
            <button
              type="button"
              onClick={() => remove(g)}
              className="rounded px-2 py-1 text-muted hover:bg-surface-2 hover:text-[var(--tone-red)]"
            >
              Delete
            </button>
          </div>
        </li>
      ))}
    </ul>
  );
}
