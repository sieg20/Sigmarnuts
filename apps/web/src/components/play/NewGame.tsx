'use client';

import { newId } from '@aos/roster';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ShareSheet } from '@/components/ShareSheet';
import { shareLink } from '@/lib/builder/share';
import { listAll } from '@/lib/builder/store';
import type { BuilderContext, SavedList } from '@/lib/builder/types';
import { snapshotCode, snapshotRoster } from '@/lib/play/lists';
import { putGame } from '@/lib/play/store';
import type { ListSnapshot, SavedGame } from '@/lib/play/types';
import { OpponentList } from './OpponentList';

/**
 * `/play/new`: pick a list and start a game with it. `#opponent=<share code>` fills in the
 * opponent's list (the import page sends a scanned link here).
 */
export function NewGame({ ctx }: { ctx: BuilderContext }) {
  const router = useRouter();
  const preselected = useSearchParams().get('list');
  const [lists, setLists] = useState<SavedList[] | null>(null);
  const [listId, setListId] = useState<string | null>(preselected);
  const [opponent, setOpponent] = useState('');
  const [extraCp, setExtraCp] = useState(false);
  const [opponentList, setOpponentList] = useState<ListSnapshot | null>(null);
  const [opening, setOpening] = useState(false);
  const [sharing, setSharing] = useState<string | null | false>(false);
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

  // An opponent's list sent here from a share link.
  useEffect(() => {
    const code = /^#opponent=(.+)$/.exec(location.hash)?.[1];
    if (!code) return;
    history.replaceState(null, '', location.pathname + location.search);
    setOpening(true);
    snapshotCode(ctx, code)
      .then(setOpponentList)
      .catch((e) =>
        setError(`Couldn't open the opponent's list: ${e instanceof Error ? e.message : e}`),
      )
      .finally(() => setOpening(false));
  }, [ctx]);

  const showMine = () => {
    const saved = lists?.find((l) => l.id === listId);
    if (!saved) return;
    setSharing(null);
    shareLink(saved.roster).then(setSharing, () => setSharing(false));
  };

  async function start() {
    const saved = lists?.find((l) => l.id === listId);
    if (!saved) return;
    setStarting(true);
    setError(null);
    try {
      const list = await snapshotRoster(ctx, saved.roster);
      const now = Date.now();
      const game: SavedGame = {
        id: newId(),
        createdAt: now,
        updatedAt: now,
        setup: {
          list,
          ...(opponentList && { opponentList }),
          opponentName: opponent.trim(),
          extraCp,
        },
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
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold">
              Their list <span className="font-normal text-muted">(optional)</span>
            </span>
            {listId && (
              <button
                type="button"
                onClick={showMine}
                className="rounded-md border border-border bg-surface px-3 py-1.5 text-sm hover:bg-surface-2"
              >
                Show my list to them
              </button>
            )}
          </div>
          <p className="text-sm text-muted">
            Swap lists: show them your code, scan theirs. Their army is then there to look at during
            the game.
          </p>
          {opening ? (
            <p className="text-sm text-muted">Opening their list…</p>
          ) : (
            <OpponentList ctx={ctx} value={opponentList} onChange={setOpponentList} />
          )}
        </div>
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
        disabled={!listId || starting || opening}
        className="w-full rounded-md bg-accent px-4 py-3 font-semibold text-accent-contrast disabled:opacity-50"
      >
        {starting ? 'Starting…' : 'Start game'}
      </button>
      <ShareSheet
        open={sharing !== false}
        onClose={() => setSharing(false)}
        title="My list"
        link={sharing || null}
      />
    </div>
  );
}
