'use client';

import { useEffect, useMemo, useState } from 'react';
import { listAll } from '@/lib/builder/store';
import type { BuilderContext, SavedList } from '@/lib/builder/types';
import { readPasted, snapshotCode, snapshotRoster, snapshotText } from '@/lib/play/lists';
import type { ListSnapshot } from '@/lib/play/types';

const GRAND_ALLIANCES = ['Order', 'Chaos', 'Death', 'Destruction'] as const;
const field = 'rounded-md border border-border bg-surface px-3 py-2 text-sm';
const btn =
  'rounded-md border border-border bg-surface px-3 py-2 text-sm font-semibold hover:bg-surface-2 disabled:opacity-50';

/** One line about a list: army, points, units. */
export function ListSummary({ list }: { list: ListSnapshot }) {
  return (
    <span className="block min-w-0">
      <span className="block truncate font-semibold">{list.name}</span>
      <span className="block text-sm text-muted">
        {list.armyName} · {list.points} pts · {list.units.length} unit
        {list.units.length === 1 ? '' : 's'}
      </span>
    </span>
  );
}

/**
 * The opponent's list: shown with Remove when there is one, otherwise the ways to get it (scan
 * their QR code, paste their link or list, or pick one of your own lists).
 */
export function OpponentList({
  ctx,
  value,
  onChange,
}: {
  ctx: BuilderContext;
  value: ListSnapshot | null;
  onChange: (list: ListSnapshot | null) => void;
}) {
  const [text, setText] = useState('');
  const [armyChoice, setArmyChoice] = useState('');
  const [mine, setMine] = useState<SavedList[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unmatched, setUnmatched] = useState<string[]>([]);
  const pasted = useMemo(() => readPasted(ctx, text), [ctx, text]);

  useEffect(() => {
    listAll()
      .then(setMine)
      .catch(() => {});
  }, []);

  const run = async (
    make: () => Promise<ListSnapshot | { list: ListSnapshot; unmatched: string[] }>,
  ) => {
    setBusy(true);
    setError(null);
    setUnmatched([]);
    try {
      const r = await make();
      if ('list' in r) {
        setUnmatched(r.unmatched);
        onChange(r.list);
      } else onChange(r);
      setText('');
      setArmyChoice('');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  if (value)
    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface p-3">
          <ListSummary list={value} />
          <button
            type="button"
            className={`${btn} shrink-0 font-normal`}
            onClick={() => {
              setUnmatched([]);
              onChange(null);
            }}
          >
            Remove
          </button>
        </div>
        {unmatched.length > 0 && (
          <p className="text-sm text-[var(--tone-orange)]">
            Left out (not found in this army): {unmatched.join(', ')}.
          </p>
        )}
      </div>
    );

  const armyId = armyChoice || (pasted.kind === 'text' ? pasted.army?.id : '') || '';

  return (
    <div className="space-y-3 rounded-xl border border-border bg-surface p-3">
      <p className="text-sm text-muted">
        <b className="text-text">Scan their code:</b> they tap <b>Share</b> on their list (or{' '}
        <b>Show my list</b> in a game) and you point your phone&apos;s camera at it. Or paste what
        they sent you:
      </p>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={3}
        spellCheck={false}
        placeholder="Their share link, or their list as text (from this app or the official one)"
        aria-label="Opponent's share link or list"
        className={`${field} w-full bg-bg font-mono`}
      />
      {pasted.kind === 'link' && (
        <button
          type="button"
          className={btn}
          disabled={busy}
          onClick={() => run(() => snapshotCode(ctx, pasted.code))}
        >
          {busy ? 'Opening…' : 'Use this list'}
        </button>
      )}
      {pasted.kind === 'text' && (
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-sm">
            Army{!pasted.army && ' (not named in the text)'}
            <select
              value={armyId}
              onChange={(e) => setArmyChoice(e.target.value)}
              className={field}
            >
              <option value="">Choose the army…</option>
              {GRAND_ALLIANCES.map((ga) => (
                <optgroup key={ga} label={ga}>
                  {ctx.armies
                    .filter((a) => a.grandAlliance === ga)
                    .sort((a, b) => a.name.localeCompare(b.name))
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
          </label>
          <button
            type="button"
            className={btn}
            disabled={busy || !armyId || !pasted.units}
            onClick={() => run(() => snapshotText(ctx, text, armyId, pasted.battlePackId))}
          >
            {busy
              ? 'Reading…'
              : `Use this list (${pasted.units} unit${pasted.units === 1 ? '' : 's'})`}
          </button>
        </div>
      )}
      {mine.length > 0 && (
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted">Or one of your lists (e.g. a friend&apos;s you saved):</span>
          <select
            value=""
            disabled={busy}
            onChange={(e) => {
              const l = mine.find((x) => x.id === e.target.value);
              if (l) run(() => snapshotRoster(ctx, l.roster));
            }}
            className={field}
          >
            <option value="">Choose a list…</option>
            {mine.map((l) => (
              <option key={l.id} value={l.id}>
                {l.roster.name} ({l.summary.armyName}, {l.summary.points} pts)
              </option>
            ))}
          </select>
        </label>
      )}
      {error && <p className="text-sm text-[var(--tone-red)]">{error}</p>}
    </div>
  );
}
