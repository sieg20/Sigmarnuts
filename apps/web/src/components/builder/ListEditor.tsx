'use client';

import {
  addForce,
  addSelection,
  choices,
  displayName,
  evaluate,
  remove,
  rename,
  type Catalog,
  type Roster,
} from '@aos/roster';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Badge } from '@/components/Badge';
import { ShareSheet } from '@/components/ShareSheet';
import { loadCatalog } from '@/lib/builder/catalog';
import { loadDetailIndex, loadUnitIndex, type DetailIndex } from '@/lib/builder/details';
import { useHistory } from '@/lib/builder/history';
import { armyOf, battlePackOf, toSaved } from '@/lib/builder/saved';
import { getList, putList } from '@/lib/builder/store';
import { shareLink } from '@/lib/builder/share';
import { listToText } from '@/lib/builder/text';
import { POINTS, type BuilderContext, type SavedList, type UnitIndex } from '@/lib/builder/types';
import {
  buildView,
  CONFIGURATION,
  DISPLAY_ONLY,
  REFERENCE,
  type ForceView,
  type ListView,
  type PlacedIssue,
  type SelectionView,
} from '@/lib/builder/view';
import { EditorContext, useEditor, type DetailsTarget, type EditorApi } from './context';
import { CasterBadges } from './CasterBadges';
import { DetailsSheet } from './DetailsSheet';
import { MoveGrip, MoveProvider, useMove, type DropState } from './Move';
import { hasOptions, Options } from './Options';
import { Picker, type PickerItem } from './Picker';
import { WarscrollPreview } from './WarscrollPreview';

/** Loads the saved list and its army's engine data, then shows the editor. */
export function ListEditor({ ctx }: { ctx: BuilderContext }) {
  const id = useSearchParams().get('id');
  const [saved, setSaved] = useState<SavedList | null | undefined>(undefined);
  const [cat, setCat] = useState<Catalog | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return setSaved(null);
    let live = true;
    getList(id)
      .then(async (l) => {
        if (!live) return;
        setSaved(l ?? null);
        if (!l) return;
        const c = await loadCatalog(ctx, l.roster.forces[0]!.catalogueId);
        if (live) setCat(c);
      })
      .catch((e) => live && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      live = false;
    };
  }, [id, ctx]);

  if (error) return <p className="text-[var(--tone-red)]">Couldn't open this list: {error}</p>;
  if (saved === null)
    return (
      <p className="text-muted">
        This list isn't saved on this device.{' '}
        <Link href="/lists" className="text-link underline">
          Back to your lists
        </Link>
      </p>
    );
  if (!saved || !cat) return <p className="text-muted">Loading list…</p>;
  return <Editor key={saved.id} ctx={ctx} saved={saved} cat={cat} />;
}

function Editor({ ctx, saved, cat }: { ctx: BuilderContext; saved: SavedList; cat: Catalog }) {
  const history = useHistory<Roster>(saved.roster);
  const roster = history.value;
  const evaluation = useMemo(() => evaluate(cat, roster), [cat, roster]);
  const view = useMemo(() => buildView(evaluation, ctx.index), [evaluation, ctx.index]);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [previewing, setPreviewing] = useState<{ entryId: string; name: string } | null>(null);
  const [units, setUnits] = useState<UnitIndex | null>(null);
  const [detailIndex, setDetailIndex] = useState<DetailIndex | null>(null);
  const [detailsTarget, setDetailsTarget] = useState<DetailsTarget | null>(null);
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'error'>('saved');

  useEffect(() => {
    loadUnitIndex(ctx.dataVersion)
      .then(setUnits)
      .catch(() => setUnits({ armies: {}, casters: {} }));
  }, [ctx.dataVersion]);

  // What each option does: the army's display data (and its parent faction's, for an Army of
  // Renown) plus the game-wide rules. Info buttons appear once it's loaded.
  const armySlugs = useMemo(() => {
    const a = armyOf(ctx, saved.roster);
    return a ? [a.slug, ...(a.parent ? [a.parent] : [])] : [];
  }, [ctx, saved.roster]);
  useEffect(() => {
    let live = true;
    loadDetailIndex(armySlugs, ctx.dataVersion)
      .then((d) => live && setDetailIndex(d))
      .catch(() => live && setDetailIndex(new Map()));
    return () => {
      live = false;
    };
  }, [armySlugs, ctx.dataVersion]);

  // Autosave every change (the first render is what's already saved).
  const savedRef = useRef(saved);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    setSaveState('saving');
    const t = setTimeout(() => {
      const next = toSaved(ctx, roster, view, savedRef.current);
      savedRef.current = next;
      putList(next)
        .then(() => setSaveState('saved'))
        .catch(() => setSaveState('error'));
    }, 300);
    return () => clearTimeout(t);
  }, [roster, view, ctx]);

  // Undo / redo shortcuts (not while typing in a field).
  const { undo, redo } = history;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, select, [contenteditable]')) return;
      if (!(e.ctrlKey || e.metaKey)) return;
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if ((k === 'z' && e.shiftKey) || k === 'y') {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo]);

  const setRoster = history.set;
  const api: EditorApi = useMemo(
    () => ({
      cat,
      ev: evaluation.ev,
      edit: (fn) => setRoster(fn(roster)),
      preview: (entryId, name) => setPreviewing({ entryId, name }),
      hasWarscroll: (entryId) => !!units?.armies[entryId],
      casterLevel: (entryId) => units?.casters[entryId],
      details: (entryId) => detailIndex?.get(entryId),
      showDetails: setDetailsTarget,
    }),
    [cat, evaluation, roster, setRoster, units, detailIndex],
  );

  // Rows remember being opened or closed; unset rows use their default.
  const setOpen = useCallback((id: string, open: boolean) => {
    setExpanded((s) => {
      const next = new Set(s);
      next.delete(open ? `closed:${id}` : id);
      next.add(open ? id : `closed:${id}`);
      return next;
    });
  }, []);

  /** Add something and open its options. */
  const addAndOpen = (fn: (r: Roster) => { roster: Roster; id: string }) => {
    const res = fn(roster);
    setRoster(res.roster);
    setOpen(res.id, true);
    requestAnimationFrame(() =>
      document.getElementById(`row-${res.id}`)?.scrollIntoView({ block: 'nearest' }),
    );
  };

  /** Scroll to a unit that just moved and flash it. */
  const showMoved = useCallback((id: string) => {
    requestAnimationFrame(() => {
      const el = document.getElementById(`row-${id}`);
      el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      el?.animate([{ backgroundColor: 'color-mix(in srgb, var(--accent) 20%, transparent)' }, {}], {
        duration: 1000,
      });
    });
  }, []);

  const army = armyOf(ctx, roster);
  const pack = battlePackOf(ctx, roster);

  return (
    <EditorContext.Provider value={api}>
      <Header
        roster={roster}
        view={view}
        armyName={army?.name ?? 'Unknown army'}
        armySlug={army?.slug}
        packName={pack?.name ?? ''}
        saveState={saveState}
        history={history}
      />

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_19rem]">
        <div className="min-w-0 space-y-6">
          <ArmyOptions view={view} expanded={expanded} setOpen={setOpen} addAndOpen={addAndOpen} />
          <MoveProvider
            cat={cat}
            roster={roster}
            forces={view.forces}
            edit={api.edit}
            onMoved={showMoved}
          >
            {view.forces.map((f) => (
              <ForceCard
                key={f.id}
                force={f}
                expanded={expanded}
                setOpen={setOpen}
                addAndOpen={addAndOpen}
              />
            ))}
          </MoveProvider>
          <AddForces view={view} ctx={ctx} addAndOpen={addAndOpen} />
        </div>
        <aside className="lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:self-start lg:overflow-y-auto">
          <IssuesPanel issues={view.issues} onJump={(row) => setOpen(row, true)} />
        </aside>
      </div>
      <DetailsSheet target={detailsTarget} onClose={() => setDetailsTarget(null)} />
      <WarscrollPreview
        target={previewing}
        version={ctx.dataVersion}
        onClose={() => setPreviewing(null)}
      />
    </EditorContext.Provider>
  );
}

// -- header ------------------------------------------------------------------------------------

function Header({
  roster,
  view,
  armyName,
  armySlug,
  packName,
  saveState,
  history,
}: {
  roster: Roster;
  view: ListView;
  armyName: string;
  armySlug?: string;
  packName: string;
  saveState: 'saved' | 'saving' | 'error';
  history: ReturnType<typeof useHistory<Roster>>;
}) {
  const { edit } = useEditor();
  const [name, setName] = useState(roster.name);
  const [copied, setCopied] = useState<'text' | null>(null);
  const [sharing, setSharing] = useState<string | null | false>(false);
  useEffect(() => setName(roster.name), [roster.name]);

  const commitName = () => {
    const n = name.trim();
    if (n && n !== roster.name) edit((r) => rename(r, n));
    else setName(roster.name);
  };

  const limit = view.limit ?? 0;
  const over = limit > 0 && view.points > limit;
  const pct = limit > 0 ? Math.min(100, (view.points / limit) * 100) : 0;

  /** Copy text, flagging which button did it; falls back to a prompt to copy by hand. */
  const copy = async (what: 'text', make: () => string | Promise<string>) => {
    const text = await make();
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      window.prompt('Copy your list:', text);
    }
  };

  const btn =
    'rounded-md border border-border bg-surface px-3 py-1.5 text-sm hover:bg-surface-2 disabled:opacity-40 disabled:hover:bg-surface';

  return (
    <div className="space-y-3">
      <div className="text-sm text-muted">
        <Link href="/lists" className="hover:text-text">
          My lists
        </Link>{' '}
        /{' '}
        {armySlug ? (
          <Link href={`/army/${armySlug}`} className="hover:text-text">
            {armyName}
          </Link>
        ) : (
          armyName
        )}{' '}
        · {packName}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={commitName}
          onKeyDown={(e) => {
            if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
            if (e.key === 'Escape') {
              setName(roster.name);
              (e.target as HTMLInputElement).blur();
            }
          }}
          aria-label="List name"
          className="w-full min-w-0 rounded-md border border-transparent bg-transparent px-1 font-display text-3xl font-bold hover:border-border focus:border-border focus:bg-surface sm:w-auto sm:flex-1"
        />
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            className={btn}
            onClick={history.undo}
            disabled={!history.canUndo}
            title="Undo (Ctrl+Z)"
          >
            Undo
          </button>
          <button
            type="button"
            className={btn}
            onClick={history.redo}
            disabled={!history.canRedo}
            title="Redo (Ctrl+Shift+Z)"
          >
            Redo
          </button>
          <button
            type="button"
            className={btn}
            title="In the official app's layout, for chats, forums and tournaments"
            onClick={() =>
              copy('text', () =>
                listToText(view, { name: roster.name, armyName, battlePack: packName }),
              )
            }
          >
            {copied === 'text' ? 'Copied' : 'Copy as text'}
          </button>
          <button
            type="button"
            className={btn}
            title="A QR code and link that open this list in the app on another phone"
            onClick={() => {
              setSharing(null);
              shareLink(roster).then(setSharing, () => setSharing(false));
            }}
          >
            Share
          </button>
          <ShareSheet
            open={sharing !== false}
            onClose={() => setSharing(false)}
            title={`Share “${roster.name}”`}
            link={sharing || null}
          />
          <Link href={`/lists/print?id=${roster.id}`} className={btn}>
            Print
          </Link>
          <Link href={`/play/new?list=${roster.id}`} className={btn}>
            Play
          </Link>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="min-w-48 flex-1">
          <div className="flex items-baseline justify-between text-sm">
            <span className={`font-semibold tabular-nums ${over ? 'text-[var(--tone-red)]' : ''}`}>
              {view.points}
              {limit > 0 && <span className="font-normal text-muted"> / {limit} pts</span>}
            </span>
            <PointsLimit limit={limit} />
          </div>
          {limit > 0 && (
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-2">
              <div
                className={`h-full rounded-full ${over ? 'bg-[var(--tone-red)]' : 'bg-accent'}`}
                style={{ width: `${pct}%` }}
              />
            </div>
          )}
        </div>
        {view.errorCount ? (
          <a href="#issues" className="text-sm font-semibold text-[var(--tone-red)]">
            {view.errorCount} problem{view.errorCount === 1 ? '' : 's'}
          </a>
        ) : (
          <span className="text-sm font-semibold text-[var(--tone-green)]">Legal list</span>
        )}
        <span className="text-xs text-muted">
          {saveState === 'saving' ? 'Saving…' : saveState === 'error' ? "Couldn't save" : 'Saved'}
        </span>
      </div>
    </div>
  );
}

function PointsLimit({ limit }: { limit: number }) {
  const { edit } = useEditor();
  return (
    <label className="text-xs text-muted">
      Limit{' '}
      <select
        value={limit}
        onChange={(e) =>
          edit((r) => ({ ...r, costLimits: { ...r.costLimits, [POINTS]: Number(e.target.value) } }))
        }
        className="rounded border border-border bg-surface px-1 py-0.5"
      >
        {[...new Set([1000, 1500, 2000, 2500, 3000, limit])]
          .sort((a, b) => a - b)
          .map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
      </select>
    </label>
  );
}

// -- rows --------------------------------------------------------------------------------------

function IssueLines({ issues }: { issues: PlacedIssue[] }) {
  if (!issues.length) return null;
  return (
    <ul className="space-y-0.5 px-3 pb-2 text-sm">
      {issues.map((i, n) => (
        <li
          key={n}
          className={i.level === 'error' ? 'text-[var(--tone-red)]' : 'text-[var(--tone-orange)]'}
        >
          {i.text}
        </li>
      ))}
    </ul>
  );
}

type SetOpen = (id: string, open: boolean) => void;

function SelectionRow({
  s,
  open,
  setOpen,
  moveFrom,
  dragging,
}: {
  s: SelectionView;
  open: boolean;
  setOpen: SetOpen;
  /** The force it's in, when it can be moved to another one. */
  moveFrom?: string;
  /** It's being dragged. */
  dragging?: boolean;
}) {
  const { cat, ev, edit, preview, hasWarscroll } = useEditor();
  const expandable = hasOptions(ev, s.id);
  const bad = s.issues.some((i) => i.level === 'error');
  return (
    <li
      id={`row-${s.id}`}
      className={`scroll-mt-24 border-b border-border last:border-b-0 ${bad ? 'bg-[var(--tone-red)]/5' : ''} ${dragging ? 'opacity-40' : ''}`}
    >
      <div className="flex items-start gap-2 px-3 py-2.5">
        {moveFrom && <MoveGrip id={s.id} name={s.name} from={moveFrom} />}
        <button
          type="button"
          onClick={() => expandable && setOpen(s.id, !open)}
          aria-expanded={expandable ? open : undefined}
          className={`flex min-w-0 flex-1 items-start gap-2 text-left ${expandable ? '' : 'cursor-default'}`}
        >
          <svg
            aria-hidden
            viewBox="0 0 16 16"
            width="12"
            height="12"
            fill="currentColor"
            className={`mt-1.5 shrink-0 text-muted transition-transform ${open ? 'rotate-90' : ''} ${
              expandable ? '' : 'invisible'
            }`}
          >
            <path d="M5 3l6 5-6 5z" />
          </svg>
          <span className="min-w-0">
            <span className="font-medium leading-tight">
              {s.name}
              {s.isUnit && s.models > 1 && (
                <span className="font-normal text-muted"> ×{s.models}</span>
              )}
            </span>
            {s.general && (
              <Badge className="ml-2" variant="accent">
                General
              </Badge>
            )}
            {s.details.length > 0 && (
              <span className="block text-sm text-muted">{s.details.join(' · ')}</span>
            )}
          </span>
        </button>
        {s.points > 0 && (
          <span className="shrink-0 pt-0.5 text-sm tabular-nums text-muted">{s.points}</span>
        )}
        {s.isUnit && hasWarscroll(s.entryId) && (
          <button
            type="button"
            onClick={() => preview(s.entryId, s.name)}
            title="Warscroll"
            aria-label={`Warscroll for ${s.name}`}
            className="shrink-0 rounded px-1.5 py-0.5 text-muted hover:bg-surface-2 hover:text-text"
          >
            <svg
              viewBox="0 0 24 24"
              width="16"
              height="16"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M4 4h12l4 4v12H4z" />
              <path d="M8 12h8M8 16h8M8 8h4" />
            </svg>
          </button>
        )}
        <button
          type="button"
          onClick={() => edit((r) => remove(cat, r, s.id))}
          title="Remove"
          aria-label={`Remove ${s.name}`}
          className="shrink-0 rounded px-1.5 py-0.5 text-muted hover:bg-surface-2 hover:text-[var(--tone-red)]"
        >
          ✕
        </button>
      </div>
      <IssueLines issues={s.issues} />
      {open && expandable && <Options nodeId={s.id} />}
    </li>
  );
}

type AddAndOpen = (fn: (r: Roster) => { roster: Roster; id: string }) => void;

/** Battle formation, lores, battle tactics, faction terrain: picks in the top force. */
function ArmyOptions({
  view,
  expanded,
  setOpen,
  addAndOpen,
}: {
  view: ListView;
  expanded: Set<string>;
  setOpen: SetOpen;
  addAndOpen: AddAndOpen;
}) {
  const { cat, ev, edit } = useEditor();
  const top = ev.byId.get(view.topId);
  const present = new Map((top?.selections ?? []).map((s) => [s.data.entryId, s.id]));
  const categoryOf = (primary?: string) =>
    primary ? ev.cat.ds.categoryName(view.catalogueId, primary) : undefined;
  const all = choices(ev, view.topId);
  const addable = all.filter(
    (c) =>
      !c.blocked &&
      !present.has(c.entryId) &&
      ![REFERENCE, CONFIGURATION].includes(categoryOf(c.primary) ?? ''),
  );
  // App settings from the data ("Allow Legends"), as toggles.
  const settings = all.filter(
    (c) => categoryOf(c.primary) === CONFIGURATION && !DISPLAY_ONLY.some((re) => re.test(c.name)),
  );
  const rows = view.armyOptions.filter(
    (s) => s.category !== CONFIGURATION && s.category !== REFERENCE,
  );
  return (
    <section className="overflow-hidden rounded-xl border border-border bg-surface">
      <h2 className="border-b border-border bg-surface-2 px-3 py-2 font-display text-lg font-bold">
        Army
      </h2>
      <ul>
        {rows.map((s) => (
          <SelectionRow
            key={s.id}
            s={s}
            // Open until something is picked inside and it has no problems.
            open={
              expanded.has(s.id) ||
              (!expanded.has(`closed:${s.id}`) && (!s.details.length || s.issues.length > 0))
            }
            setOpen={setOpen}
          />
        ))}
      </ul>
      {addable.length > 0 && (
        <div className="flex flex-wrap gap-1.5 border-t border-border px-3 py-2.5">
          {addable.map((c) => (
            <button
              key={c.entryId}
              type="button"
              onClick={() => addAndOpen((r) => addSelection(cat, r, view.topId, c.entryId))}
              className="rounded-md border border-dashed border-border px-2.5 py-1 text-sm text-muted hover:border-accent hover:text-text"
            >
              + {displayName(c.name)}
            </button>
          ))}
        </div>
      )}
      {settings.length > 0 && (
        <div className="flex flex-wrap gap-4 border-t border-border px-3 py-2 text-sm text-muted">
          {settings.map((c) => {
            const id = present.get(c.entryId);
            return (
              <label key={c.entryId} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={!!id}
                  onChange={() =>
                    edit((r) =>
                      id ? remove(cat, r, id) : addSelection(cat, r, view.topId, c.entryId).roster,
                    )
                  }
                />
                {c.name}
              </label>
            );
          })}
        </div>
      )}
    </section>
  );
}

/** A force card while a unit is dragged: where it can go stands out, the rest fades. */
const DROP_STYLE: Record<NonNullable<DropState> | 'none', string> = {
  none: '',
  source: '',
  ok: 'ring-2 ring-accent/40',
  over: 'ring-2 ring-accent shadow-lg',
  blocked: 'opacity-50',
  'over-blocked': 'opacity-50 ring-2 ring-[var(--tone-red)]',
};

function ForceCard({
  force,
  expanded,
  setOpen,
  addAndOpen,
}: {
  force: ForceView;
  expanded: Set<string>;
  setOpen: SetOpen;
  addAndOpen: AddAndOpen;
}) {
  const { cat, ev, edit, preview, hasWarscroll, casterLevel } = useEditor();
  const { dragging, dropState } = useMove();
  const [picking, setPicking] = useState(false);
  const node = ev.byId.get(force.id);
  const items: PickerItem[] = useMemo(() => {
    if (!picking || !node || node.kind !== 'force') return [];
    const list = choices(ev, force.id).map((c) => ({
      id: c.entryId,
      name: c.name,
      group: displayName(
        (c.primary && cat.ds.categoryName(node.catalogueId, c.primary)) || 'Other',
      ),
      points: c.costs[POINTS],
      blocked: c.blocked,
      badges: <CasterBadges level={casterLevel(c.def.entry.id)} />,
      extra: hasWarscroll(c.def.entry.id) ? (
        <button
          type="button"
          onClick={() => preview(c.def.entry.id, c.name)}
          className="shrink-0 rounded px-2 py-2 text-xs text-muted hover:bg-surface-2 hover:text-text"
        >
          Warscroll
        </button>
      ) : undefined,
    }));
    // Heroes first, then by category and name.
    return list.sort(
      (a, b) =>
        Number(!/hero|leader/i.test(a.group)) - Number(!/hero|leader/i.test(b.group)) ||
        a.group.localeCompare(b.group) ||
        a.name.localeCompare(b.name),
    );
  }, [picking, node, ev, force.id, cat, hasWarscroll, preview, casterLevel]);

  const isRegiment = force.kind === 'regiment';
  const leaderless = isRegiment && force.selections.length === 0;
  const canAdd = force.kind !== 'renown';

  return (
    <section
      id={`row-${force.id}`}
      data-drop-force={force.id}
      className={`scroll-mt-24 overflow-hidden rounded-xl border border-border bg-surface transition-[opacity,box-shadow] ${DROP_STYLE[dropState(force.id) ?? 'none']}`}
    >
      <div className="flex items-center gap-2 border-b border-border bg-surface-2 px-3 py-2">
        <h2 className="min-w-0 flex-1 font-display text-lg font-bold">
          {force.label}
          {force.kind === 'renown' && <Badge className="ml-2">Regiment of Renown</Badge>}
        </h2>
        <span className="text-sm font-semibold tabular-nums">{force.points} pts</span>
        <button
          type="button"
          onClick={() => edit((r) => remove(cat, r, force.id))}
          aria-label={`Remove ${force.label}`}
          title="Remove"
          className="rounded px-1.5 py-0.5 text-muted hover:bg-surface hover:text-[var(--tone-red)]"
        >
          ✕
        </button>
      </div>
      <IssueLines issues={force.issues} />
      <ul>
        {force.selections.map((s) => (
          <SelectionRow
            key={s.id}
            s={s}
            open={expanded.has(s.id)}
            setOpen={setOpen}
            moveFrom={canAdd && s.isUnit ? force.id : undefined}
            dragging={dragging === s.id}
          />
        ))}
      </ul>
      {canAdd && (
        <div className="border-t border-border px-3 py-2">
          <button
            type="button"
            onClick={() => setPicking(true)}
            className="rounded-md px-2 py-1 text-sm font-semibold text-link hover:bg-surface-2"
          >
            + {leaderless ? 'Add a leader' : 'Add unit'}
          </button>
        </div>
      )}
      <Picker
        open={picking}
        onOpenChange={setPicking}
        title={leaderless ? `Choose a leader for ${force.label}` : `Add to ${force.label}`}
        description={
          leaderless
            ? 'A regiment starts with its leader; the leader decides which units can join.'
            : undefined
        }
        items={items}
        onPick={(entryId) => addAndOpen((r) => addSelection(cat, r, force.id, entryId))}
      />
    </section>
  );
}

function AddForces({
  view,
  ctx,
  addAndOpen,
}: {
  view: ListView;
  ctx: BuilderContext;
  addAndOpen: AddAndOpen;
}) {
  const { cat, details, showDetails } = useEditor();
  const [picking, setPicking] = useState(false);
  const plain = view.addable.filter((f) => f.kind !== 'renown');
  const renown = view.addable
    .filter((f) => f.kind === 'renown')
    .sort((a, b) => a.name.localeCompare(b.name));
  const add = (entryId: string) => {
    const f = view.addable.find((x) => x.entryId === entryId);
    if (f) addAndOpen((r) => addForce(cat, r, view.topId, f.entryId, f.catalogueId));
  };
  return (
    <div className="flex flex-wrap gap-2">
      {plain.map((f) => (
        <button
          key={f.entryId}
          type="button"
          disabled={!!f.blocked}
          title={f.blocked}
          onClick={() => add(f.entryId)}
          className="rounded-md border border-dashed border-border px-3 py-2 text-sm font-semibold hover:border-accent disabled:opacity-50"
        >
          +{' '}
          {f.kind === 'regiment' ? 'Regiment' : f.kind === 'auxiliary' ? 'Auxiliary Units' : f.name}
        </button>
      ))}
      {renown.length > 0 && (
        <button
          type="button"
          onClick={() => setPicking(true)}
          className="rounded-md border border-dashed border-border px-3 py-2 text-sm font-semibold hover:border-accent"
        >
          + Regiment of Renown
        </button>
      )}
      <Picker
        open={picking}
        onOpenChange={setPicking}
        title="Add a Regiment of Renown"
        description="Regiments of Renown your army can take. Each comes with its units."
        items={renown.map((f) => ({
          id: f.entryId,
          name: displayName(f.name),
          group: '',
          points: ctx.renownPoints[f.name],
          blocked: f.blocked,
          extra: details(f.entryId) ? (
            <button
              type="button"
              onClick={() => showDetails({ title: 'Regiment of Renown', entryIds: [f.entryId] })}
              className="shrink-0 rounded px-2 py-2 text-xs text-muted hover:bg-surface-2 hover:text-text"
            >
              Details
            </button>
          ) : undefined,
        }))}
        onPick={add}
      />
    </div>
  );
}

function IssuesPanel({ issues, onJump }: { issues: PlacedIssue[]; onJump: (row: string) => void }) {
  return (
    <div id="issues" className="scroll-mt-24 rounded-xl border border-border bg-surface">
      <h2 className="border-b border-border px-3 py-2 font-display text-lg font-bold">
        {issues.length ? 'Problems' : 'No problems'}
      </h2>
      {!issues.length && (
        <p className="px-3 py-3 text-sm text-muted">
          This list follows every rule the data checks.
        </p>
      )}
      <ul className="divide-y divide-border text-sm">
        {issues.map((i, n) => (
          <li key={n}>
            <button
              type="button"
              disabled={!i.row}
              onClick={() => {
                if (!i.row) return;
                onJump(i.row);
                const el = document.getElementById(`row-${i.row}`);
                el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
                el?.animate(
                  [{ outline: '2px solid var(--accent)' }, { outline: '2px solid transparent' }],
                  { duration: 1200 },
                );
              }}
              className="flex w-full gap-2 px-3 py-2 text-left enabled:hover:bg-surface-2"
            >
              <span
                aria-hidden
                className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                  i.level === 'error' ? 'bg-[var(--tone-red)]' : 'bg-[var(--tone-orange)]'
                }`}
              />
              <span>{i.text}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
