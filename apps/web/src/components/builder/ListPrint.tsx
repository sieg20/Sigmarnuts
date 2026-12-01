'use client';

import { evaluate, type SelNode } from '@aos/roster';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AbilityGrid } from '@/components/AbilityCard';
import { TacticTiers } from '@/components/TacticCard';
import { loadCatalog } from '@/lib/builder/catalog';
import { loadDetailIndex, type Detail } from '@/lib/builder/details';
import { armyOf, battlePackOf } from '@/lib/builder/saved';
import { getList } from '@/lib/builder/store';
import { drops } from '@/lib/builder/text';
import type { BuilderContext, SavedList } from '@/lib/builder/types';
import { buildView, CONFIGURATION, REFERENCE, type ListView } from '@/lib/builder/view';

interface Picked {
  id: string;
  detail: Detail;
  /** The unit that carries it (enhancements), if any. */
  on?: string;
}

interface Loaded {
  saved: SavedList;
  view: ListView;
  armyName: string;
  packName: string;
  picks: Picked[];
}

/** `/lists/print?id=`: the list and the rules of everything picked for it, ready to print. */
export function ListPrint({ ctx }: { ctx: BuilderContext }) {
  const id = useSearchParams().get('id');
  const [state, setState] = useState<Loaded | { error: string } | null>(null);

  useEffect(() => {
    if (!id) return;
    let live = true;
    (async (): Promise<Loaded> => {
      const saved = await getList(id);
      if (!saved) throw new Error('This list isn’t saved on this device.');
      const army = armyOf(ctx, saved.roster);
      if (!army) throw new Error("This list's army isn't in this version of the app.");
      const [cat, details] = await Promise.all([
        loadCatalog(ctx, army.id),
        loadDetailIndex([army.slug, ...(army.parent ? [army.parent] : [])], ctx.dataVersion),
      ]);
      const { ev } = evaluate(cat, saved.roster);
      const view = buildView(evaluate(cat, saved.roster), ctx.index);

      // Everything picked that has rules to show, in list order, once each.
      const picks: Picked[] = [];
      const seen = new Set<string>();
      const walk = (n: SelNode, unit?: string) => {
        if (n.state.hidden) return;
        const d = details.get(n.data.entryId) ?? details.get(n.def.entry.id);
        if (d && !seen.has(n.def.entry.id)) {
          seen.add(n.def.entry.id);
          picks.push({ id: n.def.entry.id, detail: d, on: unit });
        }
        const isUnit = 'type' in n.def.entry && n.def.entry.type === 'unit';
        for (const c of n.selections) walk(c, isUnit ? n.state.name : unit);
      };
      const top = ev.root.forces[0]!;
      for (const s of top.selections) walk(s);
      for (const f of top.forces) for (const s of f.selections) walk(s);

      return {
        saved,
        view,
        armyName: army.name,
        packName: battlePackOf(ctx, saved.roster)?.name ?? '',
        picks,
      };
    })()
      .then((s) => live && setState(s))
      .catch((e) => live && setState({ error: e instanceof Error ? e.message : String(e) }));
    return () => {
      live = false;
    };
  }, [ctx, id]);

  if (!id) return <p className="text-muted">No list chosen.</p>;
  if (!state) return <p className="text-muted">Loading list…</p>;
  if ('error' in state) return <p className="text-[var(--tone-red)]">{state.error}</p>;

  const { saved, view, armyName, packName, picks } = state;
  const options = view.armyOptions.filter(
    (s) => s.category !== REFERENCE && s.category !== CONFIGURATION,
  );
  const army = picks.filter((p) => !p.on);
  const enhancements = picks.filter((p) => p.on);

  return (
    <article className="space-y-6 text-sm">
      <div className="flex flex-wrap gap-2 print:hidden">
        <button
          type="button"
          onClick={() => window.print()}
          className="rounded-md bg-accent px-4 py-2 font-semibold text-accent-contrast"
        >
          Print
        </button>
        <Link
          href={`/lists/edit?id=${saved.id}`}
          className="rounded-md border border-border px-4 py-2 font-semibold hover:bg-surface-2"
        >
          Back to the list
        </Link>
      </div>

      <header className="border-b-2 border-text pb-2">
        <h1 className="font-display text-3xl font-bold">{saved.roster.name}</h1>
        <p className="text-muted">
          {armyName} · {packName} · {view.points}
          {view.limit ? ` / ${view.limit}` : ''} pts · {drops(view)} drop
          {drops(view) === 1 ? '' : 's'}
          {view.errorCount
            ? ` · ${view.errorCount} unresolved problem${view.errorCount === 1 ? '' : 's'}`
            : ''}
        </p>
      </header>

      {options.length > 0 && (
        <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-[max-content_1fr]">
          {options.map((s) =>
            /terrain/i.test(s.category ?? '') ? (
              <div key={s.id} className="contents">
                <dt className="font-semibold">Faction Terrain</dt>
                <dd>{s.name}</dd>
              </div>
            ) : (
              <div key={s.id} className="contents">
                <dt className="font-semibold">{s.name}</dt>
                <dd>{s.picks.join(', ') || '—'}</dd>
              </div>
            ),
          )}
        </dl>
      )}

      <div className="grid gap-4 sm:grid-cols-2 print:grid-cols-2">
        {view.forces
          .filter((f) => f.selections.length)
          .map((f) => (
            <section key={f.id} className="break-inside-avoid rounded-lg border border-border p-3">
              <h2 className="mb-1 flex justify-between font-display text-lg font-bold">
                <span>{f.label}</span>
                <span className="tabular-nums">{f.points}</span>
              </h2>
              <ul className="space-y-1">
                {f.selections.map((s) => (
                  <li key={s.id}>
                    <div className="flex justify-between gap-2">
                      <span className="font-semibold">
                        {s.name}
                        {s.isUnit && s.models > 1 ? ` (${s.models})` : ''}
                      </span>
                      {s.points > 0 && <span className="tabular-nums">{s.points}</span>}
                    </div>
                    {(s.general || s.details.length > 0) && (
                      <div className="pl-3 text-muted">
                        {[s.general ? 'General' : '', ...s.details].filter(Boolean).join(' · ')}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
      </div>

      {army.length > 0 && <Rules title="Army rules you picked" picks={army} />}
      {enhancements.length > 0 && <Rules title="Enhancements" picks={enhancements} />}
    </article>
  );
}

function Rules({ title, picks }: { title: string; picks: Picked[] }) {
  return (
    <section className="space-y-3">
      <h2 className="border-b border-border font-display text-xl font-bold">{title}</h2>
      {picks.map((p) => (
        <div key={p.id} className="break-inside-avoid space-y-2">
          <h3 className="font-display text-lg font-bold">
            {name(p.detail)}
            {p.on && <span className="font-sans text-sm font-normal text-muted"> · {p.on}</span>}
          </h3>
          {p.detail.kind === 'tactic' ? (
            <TacticTiers card={p.detail.card} />
          ) : p.detail.kind === 'renown' ? (
            <AbilityGrid abilities={p.detail.regiment.abilities} />
          ) : (
            <>
              <AbilityGrid abilities={p.detail.option.abilities} />
              {p.detail.option.manifestations.length > 0 && (
                <p className="text-muted">Summons: {p.detail.option.manifestations.join(', ')}</p>
              )}
            </>
          )}
        </div>
      ))}
    </section>
  );
}

const name = (d: Detail) =>
  d.kind === 'option' ? d.option.name : d.kind === 'tactic' ? d.card.name : d.regiment.name;
