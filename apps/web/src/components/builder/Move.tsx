'use client';

/**
 * Moving units between regiments: drag a unit by its grip onto another force card (mouse, pen
 * or touch, through pointer events), or click / tap / press Enter on the grip for a "Move to"
 * list. Where a unit may go comes from the engine (`moveTargets`), so a card only accepts a
 * unit its leader can take.
 */
import { moveSelection, moveTargets, type Catalog, type Roster } from '@aos/roster';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { ForceView } from '@/lib/builder/view';
import { Picker } from './Picker';

interface Unit {
  id: string;
  name: string;
  /** The force it's in now. */
  from: string;
}

interface Drag extends Unit {
  /** Force id -> why it's blocked (undefined: it can go there). Forces not listed: never. */
  targets: Map<string, string | undefined>;
  x: number;
  y: number;
  over?: string;
}

/** How a force card should look while a unit is dragged. */
export type DropState = 'source' | 'ok' | 'over' | 'blocked' | 'over-blocked' | undefined;

interface MoveApi {
  /** Pointer and click handlers for a unit's grip. */
  grip: (unit: Unit) => {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => void;
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => void;
    onPointerUp: (e: React.PointerEvent<HTMLElement>) => void;
    onPointerCancel: () => void;
    onClick: () => void;
  };
  /** The unit being dragged, if any. */
  dragging?: string;
  dropState: (forceId: string) => DropState;
  /** Whether units can move at all (there's more than one force to move between). */
  enabled: boolean;
}

const MoveContext = createContext<MoveApi | null>(null);

export function useMove(): MoveApi {
  const api = useContext(MoveContext);
  if (!api) throw new Error('useMove outside MoveProvider');
  return api;
}

/** Pixels a pointer has to travel before a press on the grip becomes a drag. */
const THRESHOLD = 6;
/** Distance from the top/bottom of the window where a drag scrolls the page. */
const EDGE = 64;

/** Units can't be dragged into or out of these: their units come with them. */
const movable = (f: ForceView) => f.kind !== 'renown';

/** The force card under a point (the floating label ignores the pointer). */
const forceAt = (x: number, y: number) =>
  (document.elementFromPoint(x, y)?.closest('[data-drop-force]') as HTMLElement | null)?.dataset
    .dropForce;

function reasonFor(f: ForceView, targets: Map<string, string | undefined>): string | undefined {
  if (targets.has(f.id)) return targets.get(f.id);
  if (f.kind === 'regiment' && !f.selections.length) return 'Choose its leader first';
  if (f.kind === 'regiment') return "Its leader can't take this unit";
  return 'Not allowed here';
}

export function MoveProvider({
  cat,
  roster,
  forces,
  edit,
  onMoved,
  children,
}: {
  cat: Catalog;
  roster: Roster;
  forces: ForceView[];
  edit: (fn: (r: Roster) => Roster) => void;
  /** Called with the unit's id after a move (to scroll to it). */
  onMoved: (id: string) => void;
  children: ReactNode;
}) {
  const [drag, setDragState] = useState<Drag | null>(null);
  const [menu, setMenu] = useState<(Unit & { targets: Map<string, string | undefined> }) | null>(
    null,
  );
  const [announce, setAnnounce] = useState('');
  const press = useRef<{ x: number; y: number; unit: Unit } | null>(null);
  /** Set when a press turned into a drag, so the click that follows doesn't open the menu. */
  const dragged = useRef(false);
  // Pointer events can arrive before React re-renders, so handlers read the drag from a ref.
  const dragRef = useRef<Drag | null>(null);
  const setDrag = useCallback((d: Drag | null) => {
    dragRef.current = d;
    setDragState(d);
  }, []);

  const targetsOf = useCallback(
    (id: string) =>
      new Map(moveTargets(cat, roster, id).map((t) => [t.forceId, t.blocked] as const)),
    [cat, roster],
  );
  const labelOf = useCallback(
    (forceId: string) => forces.find((f) => f.id === forceId)?.label ?? 'that force',
    [forces],
  );

  const move = useCallback(
    (unit: Unit, to: string) => {
      edit((r) => moveSelection(cat, r, unit.id, to));
      setAnnounce(`Moved ${unit.name} to ${labelOf(to)}.`);
      onMoved(unit.id);
    },
    [cat, edit, labelOf, onMoved],
  );

  // While dragging: Escape cancels, and holding near the top/bottom edge scrolls the page.
  const active = !!drag;
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        press.current = null;
        setDrag(null);
      }
    };
    let frame = 0;
    const tick = () => {
      const d = dragRef.current;
      if (d) {
        const dy =
          d.y < EDGE
            ? -(EDGE - d.y) / 4
            : d.y > innerHeight - EDGE
              ? (d.y - innerHeight + EDGE) / 4
              : 0;
        if (dy) {
          scrollBy(0, dy);
          const over = forceAt(d.x, d.y);
          if (over !== d.over) setDrag({ ...d, over });
        }
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    window.addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('keydown', onKey);
    };
  }, [active, setDrag]);

  const grip: MoveApi['grip'] = (unit) => ({
    onPointerDown: (e) => {
      if (e.button !== 0) return;
      press.current = { x: e.clientX, y: e.clientY, unit };
      dragged.current = false;
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove: (e) => {
      const p = press.current;
      if (!p || p.unit.id !== unit.id) return;
      const d = dragRef.current;
      if (!d) {
        if (Math.hypot(e.clientX - p.x, e.clientY - p.y) < THRESHOLD) return;
        dragged.current = true;
        setDrag({ ...unit, targets: targetsOf(unit.id), x: e.clientX, y: e.clientY });
        return;
      }
      setDrag({ ...d, x: e.clientX, y: e.clientY, over: forceAt(e.clientX, e.clientY) });
    },
    onPointerUp: (e) => {
      const d = dragRef.current;
      press.current = null;
      if (!d) return;
      setDrag(null);
      const to = forceAt(e.clientX, e.clientY);
      if (to && to !== d.from && d.targets.has(to) && !d.targets.get(to)) move(d, to);
    },
    onPointerCancel: () => {
      press.current = null;
      setDrag(null);
    },
    onClick: () => {
      if (dragged.current) {
        dragged.current = false;
        return;
      }
      setMenu({ ...unit, targets: targetsOf(unit.id) });
    },
  });

  const dropState = (forceId: string): DropState => {
    if (!drag) return undefined;
    if (forceId === drag.from) return 'source';
    const ok = drag.targets.has(forceId) && !drag.targets.get(forceId);
    if (drag.over === forceId) return ok ? 'over' : 'over-blocked';
    return ok ? 'ok' : 'blocked';
  };

  const enabled = forces.filter(movable).length > 1;
  const api: MoveApi = { grip, dragging: drag?.id, dropState, enabled };

  const overForce = drag?.over ? forces.find((f) => f.id === drag.over) : undefined;
  const hint = !drag
    ? ''
    : !overForce || overForce.id === drag.from
      ? 'Drop on another regiment'
      : drag.targets.has(overForce.id) && !drag.targets.get(overForce.id)
        ? `Move to ${overForce.label}`
        : (reasonFor(overForce, drag.targets) ?? 'Not allowed here');
  const hintBad =
    !!overForce && overForce.id !== drag?.from && dropState(overForce.id) === 'over-blocked';

  return (
    <MoveContext.Provider value={api}>
      {children}
      {drag && (
        <div
          aria-hidden
          className="pointer-events-none fixed z-50 max-w-64 -translate-x-1/2 -translate-y-[calc(100%+12px)] rounded-lg border border-border bg-surface px-3 py-2 text-sm shadow-lg"
          style={{ left: drag.x, top: drag.y }}
        >
          <div className="truncate font-medium">{drag.name}</div>
          <div className={hintBad ? 'text-[var(--tone-red)]' : 'text-muted'}>{hint}</div>
        </div>
      )}
      <Picker
        open={!!menu}
        onOpenChange={(o) => !o && setMenu(null)}
        title={menu ? `Move ${menu.name} to…` : ''}
        description="Drag a unit by its grip, or pick where it goes."
        empty="There's nowhere else this unit can go."
        items={
          menu
            ? forces
                .filter((f) => movable(f) && f.id !== menu.from)
                .map((f) => ({
                  id: f.id,
                  name: f.label,
                  group: '',
                  blocked: reasonFor(f, menu.targets),
                }))
            : []
        }
        onPick={(forceId) => menu && move(menu, forceId)}
      />
      <div role="status" aria-live="polite" className="sr-only">
        {announce}
      </div>
    </MoveContext.Provider>
  );
}

/** The handle a unit is dragged by (also opens the "Move to" list). */
export function MoveGrip({ id, name, from }: Unit) {
  const { grip, enabled } = useMove();
  if (!enabled) return null;
  return (
    <button
      type="button"
      {...grip({ id, name, from })}
      title="Drag to another regiment, or click to choose where it goes"
      aria-label={`Move ${name}`}
      className="-my-1 -ml-2 shrink-0 cursor-grab touch-none rounded p-2 text-muted hover:bg-surface-2 hover:text-text active:cursor-grabbing"
    >
      <svg aria-hidden viewBox="0 0 16 16" width="14" height="14" fill="currentColor">
        <circle cx="5.5" cy="3.5" r="1.3" />
        <circle cx="10.5" cy="3.5" r="1.3" />
        <circle cx="5.5" cy="8" r="1.3" />
        <circle cx="10.5" cy="8" r="1.3" />
        <circle cx="5.5" cy="12.5" r="1.3" />
        <circle cx="10.5" cy="12.5" r="1.3" />
      </svg>
    </button>
  );
}
