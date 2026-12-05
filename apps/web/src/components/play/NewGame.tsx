'use client';

import { evaluate, newId } from '@aos/roster';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { loadCatalog } from '@/lib/builder/catalog';
import { loadUnitIndex } from '@/lib/builder/details';
import { armyOf, battlePackOf } from '@/lib/builder/saved';
import { listAll } from '@/lib/builder/store';
import type { BuilderContext, SavedList } from '@/lib/builder/types';
import { snapshotList } from '@/lib/play/snapshot';
import { putGame } from '@/lib/play/store';
import type { SavedGame } from '@/lib/play/types';

/** `/play/new`: pick a list and start a game with it. */
export function NewGame({ ctx }: { ctx: BuilderContext }) {
  const router = useRouter();
  const preselected = useSearchParams().get('list');
  const [lists, setLists] = useState<SavedList[] | null>(null);
  const [listId, setListId] = useState<string | null>(preselected);
  const [opponent, setOpponent] = useState('');
  const [extraCp, setExtraCp] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listAll()
      .then((l) => {
        setLists(l);
        setListId((id) => (id && l.some((x) => x.id === id) ? id : (l[0]?.id ?? null)));
      })
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  async function start() {
    const saved = lists?.find((l) => l.id === listId);
    if (!saved) return;
    setStarting(true);
    setError(null);
    try {
      const army = armyOf(ctx, saved.roster);
      if (!army) throw new Error("This list's army isn't in this version of the app.");
      const [cat, units] = await Promise.all([
        loadCatalog(ctx, army.id),
        loadUnitIndex(ctx.dataVersion),
      ]);
      const list = snapshotList(
        saved,
        evaluate(cat, saved.roster),
        ctx.index,
        army,
        units,
        battlePackOf(ctx, saved.roster)?.name ?? '',
      );
      const now = Date.now();
      const game: SavedGame = {
        id: newId(),
        createdAt: now,
        updatedAt: now,
        setup: { list, opponentName: opponent.trim(), extraCp },
        events: [],
      };
      await putGame(game);
      router.push(`/play/game?id=${game.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setStarting(false);
    }
  }

  if (!lists) return <p className="text-muted">{error ?? 'Loading your lists…'}</p>;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <div className="text-sm text-muted">
          <Link href="/play" className="hover:text-text">
            Play
          </Link>{' '}
          / New game
        </div>
        <h1 className="font-display text-3xl font-bold">New game</h1>
      </div>

      {!lists.length ? (
        <p className="rounded-xl border border-dashed border-border p-6 text-center text-muted">
          You have no lists yet.{' '}
          <Link href="/lists/new" className="text-link underline">
            Build one
          </Link>{' '}
          or{' '}
          <Link href="/lists/import" className="text-link underline">
            import one
          </Link>{' '}
          first.
        </p>
      ) : (
        <fieldset className="space-y-2">
          <legend className="mb-2 font-display text-lg font-bold">Your army</legend>
          {lists.map((l) => (
            <label
              key={l.id}
              className={`flex cursor-pointer items-center gap-3 rounded-xl border bg-surface p-3 ${
                l.id === listId ? 'border-accent' : 'border-border hover:border-accent/50'
              }`}
            >
              <input
                type="radio"
                name="list"
                checked={l.id === listId}
                onChange={() => setListId(l.id)}
                className="accent-[var(--accent)]"
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{l.roster.name}</span>
                <span className="block text-sm text-muted">
                  {l.summary.armyName} · {l.summary.points} pts
                  {l.summary.errors ? (
                    <span className="text-[var(--tone-red)]">
                      {' '}
                      · {l.summary.errors} problem{l.summary.errors === 1 ? '' : 's'}
                    </span>
                  ) : null}
                </span>
              </span>
            </label>
          ))}
        </fieldset>
      )}

      <div className="space-y-3">
        <label className="block">
          <span className="font-display text-lg font-bold">Opponent</span>
          <input
            value={opponent}
            onChange={(e) => setOpponent(e.target.value)}
            placeholder="Name or army (optional)"
            className="mt-1 w-full rounded-md border border-border bg-surface px-3 py-2"
          />
        </label>
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            checked={extraCp}
            onChange={(e) => setExtraCp(e.target.checked)}
            className="mt-0.5 accent-[var(--accent)]"
          />
          <span>
            My opponent has more auxiliary units than me
            <span className="block text-muted">
              You get 1 extra command point each battle round.
            </span>
          </span>
        </label>
      </div>

      {error && <p className="text-[var(--tone-red)]">{error}</p>}
      <button
        type="button"
        onClick={start}
        disabled={!listId || starting}
        className="w-full rounded-md bg-accent px-4 py-3 font-semibold text-accent-contrast disabled:opacity-50"
      >
        {starting ? 'Starting…' : 'Start game'}
      </button>
    </div>
  );
}
