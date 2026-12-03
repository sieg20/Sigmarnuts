'use client';

import { createRoster, evaluate } from '@aos/roster';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { Badge } from '@/components/Badge';
import { loadCatalog } from '@/lib/builder/catalog';
import { tickAllowLegends } from '@/lib/builder/legends';
import { toSaved } from '@/lib/builder/saved';
import { buildView } from '@/lib/builder/view';
import { putList } from '@/lib/builder/store';
import { POINTS, type BuilderArmy, type BuilderContext } from '@/lib/builder/types';

const GRAND_ALLIANCES = ['Order', 'Chaos', 'Death', 'Destruction'] as const;
const POINT_PRESETS = [1000, 1500, 2000];

export function NewList({ ctx }: { ctx: BuilderContext }) {
  const router = useRouter();
  const [armyId, setArmyId] = useState<string | null>(null);
  const [filter, setFilter] = useState('');
  const [showLegends, setShowLegends] = useState(false);
  const packs = ctx.index.battlePacks;
  const [packId, setPackId] = useState(packs.at(-1)?.id ?? '');
  const [points, setPoints] = useState(2000);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const army = ctx.armies.find((a) => a.id === armyId);
  // Battle packs list the armies they allow; offer only those for this army.
  const packsFor = (a: BuilderArmy) =>
    packs.filter((p) => ctx.index.battlePacksByArmy[a.id]?.includes(p.id));
  const armyPacks = army ? packsFor(army) : packs;
  const pack = armyPacks.some((p) => p.id === packId) ? packId : (armyPacks.at(-1)?.id ?? '');

  const tree = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const match = (a: BuilderArmy) => !q || a.name.toLowerCase().includes(q);
    return GRAND_ALLIANCES.map((ga) => ({
      ga,
      factions: ctx.armies
        .filter((a) => a.kind === 'faction' && a.grandAlliance === ga)
        .filter((a) => showLegends || !a.legends)
        .map((f) => ({
          faction: f,
          renown: ctx.armies.filter(
            (a) => a.parent === f.slug && (showLegends || !a.legends) && (match(a) || match(f)),
          ),
        }))
        .filter(({ faction, renown }) => match(faction) || renown.length > 0),
    })).filter((g) => g.factions.length > 0);
  }, [ctx.armies, filter, showLegends]);

  async function create() {
    if (!army || !pack) return;
    setBusy(true);
    setError(null);
    try {
      const cat = await loadCatalog(ctx, army.id);
      let roster = createRoster(cat, {
        name: name.trim() || `${army.name} list`,
        catalogueId: army.id,
        forceEntryId: pack,
        costLimits: { [POINTS]: points },
      });
      // Every unit of a Legends army is Legends: without this, nothing could be added.
      if (army.legends) roster = tickAllowLegends(cat, roster);
      await putList(toSaved(ctx, roster, buildView(evaluate(cat, roster), ctx.index)));
      router.push(`/lists/edit?id=${roster.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  const armyButton = (a: BuilderArmy, sub = false) => (
    <button
      key={a.id}
      type="button"
      onClick={() => setArmyId(a.id)}
      aria-pressed={armyId === a.id}
      className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-surface-2 ${
        sub ? 'pl-7 text-sm' : 'font-medium'
      } ${armyId === a.id ? 'bg-surface-2 text-link' : ''}`}
    >
      <span>
        {sub ? a.name.replace(/^.* - /, '') : a.name}
        {a.legends && <Badge className="ml-2">Legends</Badge>}
      </span>
      {!packsFor(a).length ? (
        <span className="text-xs text-muted">Not in any battle pack</span>
      ) : (
        sub && <span className="text-xs text-muted">Army of Renown</span>
      )}
    </button>
  );

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
      <section>
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <input
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter armies"
            className="min-w-0 flex-1 rounded-md border border-border bg-surface px-3 py-2 text-sm"
          />
          <label className="flex items-center gap-2 text-sm text-muted">
            <input
              type="checkbox"
              checked={showLegends}
              onChange={(e) => setShowLegends(e.target.checked)}
            />
            Show Legends
          </label>
        </div>
        <div className="grid gap-6 md:grid-cols-2">
          {tree.map(({ ga, factions }) => (
            <div key={ga}>
              <h2 className="mb-2 font-display text-sm font-bold uppercase tracking-[0.2em] text-muted">
                {ga}
              </h2>
              <ul className="overflow-hidden rounded-xl border border-border bg-surface">
                {factions.map(({ faction, renown }) => (
                  <li key={faction.id} className="border-b border-border last:border-b-0">
                    {armyButton(faction)}
                    {renown.map((r) => armyButton(r, true))}
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {!tree.length && <p className="text-muted">No armies match.</p>}
        </div>
      </section>

      <aside className="lg:sticky lg:top-20 lg:self-start">
        <div className="space-y-4 rounded-xl border border-border bg-surface p-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wide text-muted">Army</div>
            <div className="mt-1 font-display text-xl font-bold">
              {army?.name ?? <span className="text-muted">Pick an army</span>}
            </div>
          </div>
          <label className="block text-sm">
            <span className="text-muted">List name</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={army ? `${army.name} list` : 'My list'}
              className="mt-1 w-full rounded-md border border-border bg-bg px-3 py-2"
            />
          </label>
          <label className="block text-sm">
            <span className="text-muted">Battle pack</span>
            <select
              value={pack}
              onChange={(e) => setPackId(e.target.value)}
              disabled={!armyPacks.length}
              className="mt-1 w-full rounded-md border border-border bg-bg px-3 py-2"
            >
              {armyPacks.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          {army && !armyPacks.length && (
            <p className="text-sm text-muted">
              No battle pack in the rules data includes this army yet (it may be for Path to Glory
              only), so a list for it can&apos;t take any units.
            </p>
          )}
          <div className="text-sm">
            <span className="text-muted">Points limit</span>
            <div className="mt-1 flex gap-2">
              {POINT_PRESETS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPoints(p)}
                  aria-pressed={points === p}
                  className={`flex-1 rounded-md border px-2 py-2 tabular-nums ${
                    points === p
                      ? 'border-accent bg-accent text-accent-contrast'
                      : 'border-border bg-bg hover:bg-surface-2'
                  }`}
                >
                  {p}
                </button>
              ))}
              <input
                type="number"
                min={0}
                step={50}
                value={points}
                onChange={(e) => setPoints(Math.max(0, Number(e.target.value) || 0))}
                aria-label="Custom points limit"
                className="w-20 rounded-md border border-border bg-bg px-2 py-2 tabular-nums"
              />
            </div>
          </div>
          <button
            type="button"
            disabled={!army || !pack || busy}
            onClick={create}
            className="w-full rounded-md bg-accent px-4 py-2.5 font-semibold text-accent-contrast disabled:opacity-50"
          >
            {busy ? 'Creating…' : 'Create list'}
          </button>
          {error && <p className="text-sm text-[var(--tone-red)]">{error}</p>}
        </div>
      </aside>
    </div>
  );
}
