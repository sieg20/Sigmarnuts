'use client';

import {
  addSelection,
  choices,
  displayName,
  remove,
  setNumber,
  swapSelection,
  type Choice,
  type SelNode,
} from '@aos/roster';
import { POINTS } from '@/lib/builder/types';
import { useEditor } from './context';

interface Section {
  node: SelNode;
  title?: string;
  choices: Choice[];
  /**
   * Picks the list has that the data no longer allows here (a General once a WARMASTER joins
   * the army). They aren't choices any more, so without these their button would vanish and
   * the error couldn't be fixed short of deleting the unit.
   */
  stale: SelNode[];
}

/** Choices for a selection and everything under it (a unit, then its models' weapons). */
function sectionsFor(ev: ReturnType<typeof useEditor>['ev'], root: SelNode): Section[] {
  const out: Section[] = [];
  const visit = (n: SelNode, title?: string) => {
    const ch = choices(ev, n.id);
    const offered = new Set(ch.map((c) => c.entryId));
    const stale = n.selections.filter(
      (c) => (c.state.hidden || c.groupHidden) && !offered.has(c.data.entryId),
    );
    if (ch.length || stale.length) out.push({ node: n, title, choices: ch, stale });
    for (const c of n.selections) {
      if (c.state.hidden) continue;
      visit(c, c.data.number > 1 ? `${c.state.name} ×${c.data.number}` : c.state.name);
    }
  };
  visit(root);
  return out;
}

const isOne = (k: { type: string; value: number }) => k.type === 'max' && k.value === 1;

function maxOf(constraints: { type: string; scope: string; value: number; id: string }[]) {
  return constraints.find((k) => k.type === 'max' && k.scope === 'parent');
}

/**
 * How a choice behaves in its slot and what picking it does: shared by the option buttons and
 * the details sheet.
 */
export function useChoice(node: SelNode, choice: Choice) {
  const { cat, edit } = useEditor();
  const chosen = node.selections.filter((s) => s.data.entryId === choice.entryId);
  const count = chosen.reduce((t, s) => t + s.data.number, 0);

  // A pick-one slot (weapon loadout, one heroic trait, one battle formation): the nearest group
  // limited to 1, per slot or per army. Picking another option while one is chosen here swaps.
  const group = [...choice.def.groups]
    .reverse()
    .find((g) => g.entry.constraints.some((k) => isOne(k) && k.scope !== 'self'));
  const groupMin = group?.entry.constraints.find((k) => k.type === 'min' && k.scope === 'parent');
  const radio = !!group;
  const required = radio && !!groupMin && groupMin.value >= 1;
  const siblings = group
    ? node.selections.filter((s) => s.def.groups.some((g) => g.entry.id === group.entry.id))
    : [];
  const canSwap = radio && siblings.length > 0;

  // Entries the data lets a slot take several of get a counter.
  const ownMax = maxOf(choice.def.entry.constraints);
  const stepper = !radio && !!ownMax && ownMax.value > 1 && count > 0;

  const blocked =
    count === 0 && choice.blocked && !(canSwap && choice.blockedBy === 'group')
      ? choice.blocked
      : undefined;

  /** Pick it (swapping out the slot's current pick), or remove it if it's picked. */
  const toggle = () => {
    if (count > 0) {
      if (required) return;
      edit((r) => chosen.reduce((acc, s) => remove(cat, acc, s.id), r));
    } else if (canSwap) {
      edit(
        (r) =>
          swapSelection(
            cat,
            r,
            siblings.map((s) => s.id),
            node.id,
            choice.entryId,
          ).roster,
      );
    } else {
      edit((r) => addSelection(cat, r, node.id, choice.entryId).roster);
    }
  };

  return {
    chosen,
    count,
    radio,
    required,
    canSwap,
    stepper,
    blocked,
    points: choice.costs[POINTS] ?? 0,
    toggle,
  };
}

function InfoIcon() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden>
      <path d="M8 1.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM0 8a8 8 0 1 1 16 0A8 8 0 0 1 0 8Zm7.25-1.5h1.5V12h-1.5V6.5ZM8 3.75a1 1 0 1 1 0 2 1 1 0 0 1 0-2Z" />
    </svg>
  );
}

function ChoiceButton({
  node,
  choice,
  onInfo,
}: {
  node: SelNode;
  choice: Choice;
  /** Show what the option does (absent when there's nothing to show). */
  onInfo?: () => void;
}) {
  const { cat, edit } = useEditor();
  const { chosen, count, radio, required, stepper, blocked, points, toggle } = useChoice(
    node,
    choice,
  );

  const base =
    'flex min-h-9 items-center gap-2 rounded-md border px-2.5 py-1.5 text-left text-sm transition-colors';
  const tone =
    count > 0
      ? 'border-accent bg-accent/10'
      : blocked
        ? 'cursor-not-allowed border-border text-muted opacity-60'
        : 'border-border bg-bg hover:border-accent';

  return (
    <div className="flex items-stretch gap-1">
      <button
        type="button"
        onClick={toggle}
        disabled={!!blocked}
        aria-pressed={count > 0}
        title={blocked ?? (required && count > 0 ? 'Pick another option to swap' : undefined)}
        className={`${base} ${tone} min-w-0 flex-1`}
      >
        <span
          aria-hidden
          className={`flex h-4 w-4 shrink-0 items-center justify-center border ${
            radio ? 'rounded-full' : 'rounded'
          } ${count > 0 ? 'border-accent bg-accent text-accent-contrast' : 'border-border'}`}
        >
          {count > 0 && (
            <svg viewBox="0 0 16 16" width="10" height="10" fill="currentColor">
              <path d="M6.2 11.4 2.8 8l1.1-1.1 2.3 2.3 5.9-5.9 1.1 1.1z" />
            </svg>
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block leading-tight">{choice.name}</span>
          {blocked && <span className="block text-xs">{blocked}</span>}
        </span>
        {points > 0 && <span className="shrink-0 text-xs tabular-nums text-muted">{points}</span>}
      </button>
      {stepper && (
        <div className="flex items-center rounded-md border border-border text-sm">
          <button
            type="button"
            aria-label={`One fewer ${choice.name}`}
            className="px-2 py-1 hover:bg-surface-2"
            onClick={() =>
              edit((r) =>
                chosen[0]!.data.number > 1
                  ? setNumber(cat, r, chosen[0]!.id, chosen[0]!.data.number - 1)
                  : remove(cat, r, chosen[0]!.id),
              )
            }
          >
            −
          </button>
          <span className="w-6 text-center tabular-nums">{count}</span>
          <button
            type="button"
            aria-label={`One more ${choice.name}`}
            disabled={!!choice.blocked}
            className="px-2 py-1 hover:bg-surface-2 disabled:opacity-40"
            onClick={() =>
              edit((r) => setNumber(cat, r, chosen[0]!.id, chosen[0]!.data.number + 1))
            }
          >
            +
          </button>
        </div>
      )}
      {onInfo && (
        <button
          type="button"
          onClick={onInfo}
          aria-label={`What ${choice.name} does`}
          title="What it does"
          className="flex w-9 shrink-0 items-center justify-center rounded-md border border-border text-muted hover:border-accent hover:text-accent"
        >
          <InfoIcon />
        </button>
      )}
    </div>
  );
}

/** A pick that's no longer allowed: shown ticked, in red; clicking removes it. */
function StaleButton({ sel }: { sel: SelNode }) {
  const { cat, edit } = useEditor();
  return (
    <button
      type="button"
      onClick={() => edit((r) => remove(cat, r, sel.id))}
      title="Remove it"
      className="flex min-h-9 items-center gap-2 rounded-md border border-[var(--tone-red)] px-2.5 py-1.5 text-left text-sm"
    >
      <span
        aria-hidden
        className="flex h-4 w-4 shrink-0 items-center justify-center rounded border border-[var(--tone-red)] text-[var(--tone-red)]"
      >
        ✕
      </span>
      <span className="min-w-0 flex-1">
        <span className="block leading-tight">{sel.state.name}</span>
        <span className="block text-xs text-[var(--tone-red)]">
          Can&apos;t be taken here · click to remove
        </span>
      </span>
    </button>
  );
}

/** Every option for a selection, grouped the way the data groups them. */
export function Options({ nodeId }: { nodeId: string }) {
  const { ev, details, showDetails } = useEditor();
  const node = ev.byId.get(nodeId);
  if (!node || node.kind !== 'selection') return null;
  const sections = sectionsFor(ev, node);
  if (!sections.length) return <p className="px-3 pb-3 text-sm text-muted">No options.</p>;
  return (
    <div className="space-y-4 px-3 pb-3">
      {sections.map((s) => {
        const groups = new Map<string, Choice[]>();
        for (const c of s.choices) {
          const group = c.groups.at(-1) ?? '';
          // A group named like its selection ("Battle Tactic Cards" inside itself) needs no label.
          const key = displayName(group) === displayName(s.node.state.name) ? '' : group;
          groups.set(key, [...(groups.get(key) ?? []), c]);
        }
        return (
          <div key={s.node.id}>
            {s.title && (
              <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
                {s.title}
              </div>
            )}
            <div className="space-y-3">
              {s.stale.length > 0 && (
                <div className="grid gap-1.5 sm:grid-cols-2">
                  {s.stale.map((x) => (
                    <StaleButton key={x.id} sel={x} />
                  ))}
                </div>
              )}
              {[...groups].map(([name, list]) => {
                const described = list.filter((c) => details(c.entryId)).map((c) => c.entryId);
                // "Compare all" shows the whole group; an option's (i) shows just that option.
                const open = (entryIds: string[]) =>
                  showDetails({
                    title: displayName(name || s.node.state.name),
                    nodeId: s.node.id,
                    entryIds,
                  });
                return (
                  <div key={name}>
                    {(name || described.length > 1) && (
                      <div className="mb-1 flex items-baseline justify-between gap-2">
                        <div className="text-sm font-semibold">{name && displayName(name)}</div>
                        {described.length > 1 && (
                          <button
                            type="button"
                            onClick={() => open(described)}
                            className="shrink-0 text-sm text-link hover:underline"
                          >
                            Compare all
                          </button>
                        )}
                      </div>
                    )}
                    <div className="grid gap-1.5 sm:grid-cols-2">
                      {list.map((c) => (
                        <ChoiceButton
                          key={c.entryId}
                          node={s.node}
                          choice={c}
                          onInfo={details(c.entryId) ? () => open([c.entryId]) : undefined}
                        />
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Whether a selection has anything to choose (to decide if it can expand). */
export function hasOptions(ev: ReturnType<typeof useEditor>['ev'], nodeId: string): boolean {
  const node = ev.byId.get(nodeId);
  return !!node && node.kind === 'selection' && sectionsFor(ev, node).length > 0;
}
