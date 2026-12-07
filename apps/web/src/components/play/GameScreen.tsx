'use client';

import type { Phase } from '@aos/aos-data/schema';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AbilityCard } from '@/components/AbilityCard';
import { WarscrollBody, WarscrollSheet } from '@/components/builder/WarscrollPreview';
import { ShareSheet } from '@/components/ShareSheet';
import { loadArmy, loadCore } from '@/lib/builder/details';
import { linkFor, shareLink } from '@/lib/builder/share';
import { getList } from '@/lib/builder/store';
import type { BuilderContext } from '@/lib/builder/types';
import { PHASE_LABEL } from '@/lib/format';
import {
  buildOpponentIndex,
  buildPlayIndex,
  canUse,
  shownIn,
  type Limit,
  type PlayAbility,
  type PlayIndex,
  type PlaySection,
} from '@/lib/play/abilities';
import {
  ALL_PHASES,
  isUsed,
  MAX_FURY,
  nextStep,
  replay,
  roundLabel,
  TURN_PHASES,
  total,
  underdogByScore,
  unitStatus,
  type GameState,
} from '@/lib/play/game';
import { armySlugsFor } from '@/lib/play/snapshot';
import { getGame, putGame } from '@/lib/play/store';
import type {
  GameEvent,
  GameSetup,
  ListSnapshot,
  NewEvent,
  SavedGame,
  Side,
} from '@/lib/play/types';
import { ListSummary, OpponentList } from './OpponentList';
import { RoundDialog, ScorePanel } from './Score';

/** Loads the game and its army data, then shows it. */
export function GameScreen({ ctx }: { ctx: BuilderContext }) {
  const id = useSearchParams().get('id');
  const [loaded, setLoaded] = useState<{ game: SavedGame; index: PlayIndex } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    let live = true;
    (async () => {
      const game = await getGame(id);
      if (!game) throw new Error('This game isn’t saved on this device.');
      const [core, ...armies] = await Promise.all([
        loadCore(ctx.dataVersion),
        ...armySlugsFor(game.setup.list).map((s) => loadArmy(s, ctx.dataVersion)),
      ]);
      return { game, index: buildPlayIndex(game.setup.list, armies, core) };
    })()
      .then((x) => live && setLoaded(x))
      .catch((e) => live && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      live = false;
    };
  }, [id, ctx.dataVersion]);

  if (!id) return <p className="text-muted">No game chosen.</p>;
  if (error)
    return (
      <p className="text-[var(--tone-red)]">
        {error}{' '}
        <Link href="/play" className="text-link underline">
          Back to your games
        </Link>
      </p>
    );
  if (!loaded) return <p className="text-muted">Loading game…</p>;
  return <Game key={loaded.game.id} ctx={ctx} saved={loaded.game} index={loaded.index} />;
}

// ---------------------------------------------------------------------------------------------

const SHORT: Record<Phase, string> = {
  deployment: 'Deploy',
  startOfBattleRound: 'Round',
  startOfTurn: 'Turn',
  hero: 'Hero',
  movement: 'Move',
  shooting: 'Shoot',
  charge: 'Charge',
  combat: 'Combat',
  endOfTurn: 'End',
};

const LIMIT_LABEL: Record<Limit, string> = {
  oncePerPhase: 'Once per phase',
  oncePerTurn: 'Once per turn',
  oncePerBattleRound: 'Once per battle round',
  oncePerBattle: 'Once per battle',
};

type Tab = 'now' | 'reactions' | 'passives' | 'units' | 'opponent' | 'score';

/** Keep the screen on while a game is open (where the browser allows it). */
function useWakeLock() {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    let live = true;
    const get = async () => {
      if (document.visibilityState !== 'visible' || !('wakeLock' in navigator)) return;
      try {
        const l = await navigator.wakeLock.request('screen');
        if (live) lock = l;
        else l.release();
      } catch {
        // Not allowed (battery saver, no user gesture yet): the screen just sleeps as usual.
      }
    };
    void get();
    const onVisible = () => void get();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      live = false;
      document.removeEventListener('visibilitychange', onVisible);
      void lock?.release();
    };
  }, []);
}

function Game({ ctx, saved, index }: { ctx: BuilderContext; saved: SavedGame; index: PlayIndex }) {
  // The setup only changes when the opponent's list is added, changed or removed.
  const [setup, setSetup] = useState<GameSetup>(saved.setup);
  const [events, setEvents] = useState<GameEvent[]>(saved.events);
  const [redo, setRedo] = useState<GameEvent[]>([]);
  const state = useMemo(() => replay(setup, events), [setup, events]);
  const [peek, setPeek] = useState<Phase | null>(null);
  const [tab, setTab] = useState<Tab>('now');
  const [roundOpen, setRoundOpen] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [showCore, setShowCore] = useState(true);
  const [viewing, setViewing] = useState<PlaySection | null>(null);
  const [allReactions, setAllReactions] = useState(false);
  const theirs = useOpponentIndex(ctx, setup.opponentList);
  useWakeLock();

  useEffect(() => {
    setShowCore(localStorage.getItem('play:hideCore') !== '1');
  }, []);
  const toggleCore = (on: boolean) => {
    setShowCore(on);
    localStorage.setItem('play:hideCore', on ? '0' : '1');
  };

  // Save every change (the first render is what's already saved).
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    putGame({ ...saved, setup, events, updatedAt: Date.now() })
      .then(() => setSaveError(false))
      .catch(() => setSaveError(true));
  }, [events, setup, saved]);

  const dispatch = useCallback((e: NewEvent) => {
    setEvents((list) => [...list, { ...e, at: Date.now() } as GameEvent]);
    setRedo([]);
  }, []);
  const undo = useCallback(() => {
    if (!events.length) return;
    setRedo((r) => [events.at(-1)!, ...r]);
    setEvents(events.slice(0, -1));
  }, [events]);
  const redoOne = useCallback(() => {
    if (!redo.length) return;
    setEvents((list) => [...list, redo[0]!]);
    setRedo(redo.slice(1));
  }, [redo]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.('input, textarea, select')) return;
      if (!(e.ctrlKey || e.metaKey)) return;
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if ((k === 'z' && e.shiftKey) || k === 'y') {
        e.preventDefault();
        redoOne();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redoOne]);

  // A new phase shows itself (stop peeking at another one).
  useEffect(() => setPeek(null), [state.phase, state.turn, state.round]);

  const phase = peek ?? state.phase;
  const mine = state.active === null ? null : state.active === 'me';
  const isOn = (s: PlaySection) =>
    !s.unitId ||
    unitStatus(state, s.unitId, s.kind === 'manifestation' ? 'off' : 'active') === 'active';
  const sections = index.sections.filter((s) => isOn(s) && (showCore || s.kind !== 'core'));
  // Abilities no unit on the battlefield can use (Unbind with no Wizard left) are left out.
  const alive = (id: string) =>
    unitStatus(state, id, index.manifestations.includes(id) ? 'off' : 'active') === 'active';
  const usable = (a: PlayAbility) => canUse(index, a, alive);

  const pick = (fn: (a: PlayAbility) => boolean) =>
    sections
      .map((s) => ({ section: s, abilities: s.abilities.filter((a) => usable(a) && fn(a)) }))
      .filter((x) => x.abilities.length);
  const unusable = [
    ...new Set(
      sections.flatMap((s) => s.abilities.filter((a) => !usable(a)).map((a) => a.ability.name)),
    ),
  ];

  const now = pick((a) => shownIn(a, phase, mine));
  // Reactions of this phase (and ones whose trigger we can't place), plus "any time" abilities.
  const reactions = pick(
    (a) =>
      !a.passive &&
      (a.reaction ? allReactions || !a.slots.length || shownIn(a, phase, mine) : !a.slots.length),
  );
  const passives = pick((a) => a.passive);
  const opp = setup.opponentName || 'Opponent';

  // The opponent's abilities in this phase: in their turn what they can use, in yours what they
  // can react with (and their "enemy turn" abilities). Read-only, on their own tab.
  const theirTurn = state.active === null ? null : state.active === 'opponent';
  const theirAlive = (id: string) =>
    unitStatus(state, id, theirs?.manifestations.includes(id) ? 'off' : 'active') === 'active';
  const theirNow = theirs
    ? theirs.sections
        .filter((s) => !s.unitId || theirAlive(s.unitId))
        .map((s) => ({
          section: s,
          abilities: s.abilities.filter(
            (a) => !a.passive && shownIn(a, phase, theirTurn) && canUse(theirs, a, theirAlive),
          ),
        }))
        .filter((x) => x.abilities.length)
    : [];
  const theirCount = theirNow.reduce((n, x) => n + x.abilities.length, 0);
  useEffect(() => {
    if (!setup.opponentList) setTab((t) => (t === 'opponent' ? 'now' : t));
  }, [setup.opponentList]);

  return (
    <div className="-mt-6 pb-24">
      <StatusBar
        state={state}
        setup={setup}
        fury={index.fury}
        phase={phase}
        peeking={peek !== null}
        setPeek={(p) => {
          setPeek(p === state.phase ? null : p);
          setTab('now');
        }}
        dispatch={dispatch}
      >
        <nav className="-mx-1 mt-1 flex gap-1 overflow-x-auto px-1 text-sm" role="tablist">
          {(
            [
              ['now', peek ? `${SHORT[phase]} (peek)` : 'Now'],
              ['reactions', 'Reactions & any time'],
              ['passives', 'Passives'],
              ['units', 'Units'],
              ...(setup.opponentList
                ? [
                    [
                      'opponent',
                      <>
                        {opp}
                        {theirCount > 0 && (
                          <span
                            className="ml-1.5 rounded-full bg-surface-2 px-1.5 py-0.5 text-xs tabular-nums text-muted"
                            title={`${theirCount} of their abilities in this phase`}
                          >
                            {theirCount}
                          </span>
                        )}
                      </>,
                    ] as [Tab, ReactNode],
                  ]
                : []),
              ['score', 'Score'],
            ] as [Tab, ReactNode][]
          ).map(([t, label]) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={`shrink-0 border-b-2 px-3 py-2 font-semibold ${
                tab === t
                  ? 'border-accent text-text'
                  : 'border-transparent text-muted hover:text-text'
              }`}
            >
              {label}
            </button>
          ))}
        </nav>
      </StatusBar>

      {saveError && (
        <p className="mt-3 text-sm text-[var(--tone-red)]">
          Couldn't save the last change on this device.
        </p>
      )}
      {index.missing.length > 0 && (
        <p className="mt-3 text-sm text-[var(--tone-orange)]">
          No warscroll found for: {index.missing.join(', ')}.
        </p>
      )}

      <div className="mt-4 space-y-6">
        {tab === 'now' && (
          <>
            {peek && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-accent/50 bg-accent/10 px-3 py-2 text-sm">
                <span>
                  Looking ahead at <b>{PHASE_LABEL[peek]}</b>. Uses are recorded in the current
                  phase.
                </span>
                <button
                  type="button"
                  onClick={() => setPeek(null)}
                  className="rounded-md border border-border bg-surface px-2.5 py-1 font-semibold"
                >
                  Back to {PHASE_LABEL[state.phase]}
                </button>
              </div>
            )}
            {!peek && state.phase === 'endOfTurn' && state.round > 0 && (
              <ScorePanel
                state={state}
                setup={setup}
                tactics={index.tactics}
                theirTactics={theirs?.tactics}
                dispatch={dispatch}
                compact
              />
            )}
            <SectionList
              groups={now}
              state={state}
              dispatch={dispatch}
              usable={!peek}
              onView={setViewing}
              empty={`Nothing of yours to use in the ${PHASE_LABEL[phase].toLowerCase()}${
                mine === null ? '' : mine ? ' of your turn' : ` of ${opp}'s turn`
              }.`}
            />
          </>
        )}
        {tab === 'reactions' && (
          <>
            <label className="flex items-center gap-2 text-sm text-muted">
              <input
                type="checkbox"
                checked={allReactions}
                onChange={(e) => setAllReactions(e.target.checked)}
                className="h-5 w-5 accent-[var(--accent)]"
              />
              Show reactions for every phase, not just the {PHASE_LABEL[phase].toLowerCase()}
            </label>
            <SectionList
              groups={reactions}
              state={state}
              dispatch={dispatch}
              usable
              onView={setViewing}
              empty="No reactions or any-time abilities in this phase."
            />
          </>
        )}
        {tab === 'passives' && (
          <SectionList
            groups={passives}
            state={state}
            dispatch={dispatch}
            usable
            onView={setViewing}
            empty="No passive abilities."
          />
        )}
        {tab === 'units' && (
          <>
            <Units
              index={index}
              state={state}
              dispatch={dispatch}
              showCore={showCore}
              setShowCore={toggleCore}
              unusable={unusable}
              onView={setViewing}
            />
            <SwapLists
              ctx={ctx}
              setup={setup}
              setOpponentList={(opponentList) =>
                setSetup(({ opponentList: _, ...rest }) => ({
                  ...rest,
                  ...(opponentList && { opponentList }),
                }))
              }
            />
          </>
        )}
        {tab === 'opponent' && setup.opponentList && (
          <Opponent
            list={setup.opponentList}
            index={theirs}
            now={theirNow}
            alive={theirAlive}
            name={opp}
            theirTurn={theirTurn}
            phase={phase}
            state={state}
            dispatch={dispatch}
            onView={setViewing}
          />
        )}
        {tab === 'score' && (
          <>
            <ScorePanel
              state={state}
              setup={setup}
              tactics={index.tactics}
              theirTactics={theirs?.tactics}
              dispatch={dispatch}
            />
            {!state.over && state.round > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (window.confirm('End the battle now? You can still undo it.'))
                    dispatch({ t: 'end' });
                }}
                className="rounded-md border border-border px-4 py-2 text-sm text-muted hover:bg-surface-2 hover:text-text"
              >
                End the battle now
              </button>
            )}
          </>
        )}
      </div>

      <NextBar
        state={state}
        setup={setup}
        dispatch={dispatch}
        openRound={() => setRoundOpen(true)}
        undo={undo}
        redo={redoOne}
        canUndo={events.length > 0}
        canRedo={redo.length > 0}
        showScore={() => setTab('score')}
      />
      <WarscrollSheet title={viewing?.title} open={!!viewing} onClose={() => setViewing(null)}>
        {viewing?.warscroll ? (
          <WarscrollBody unit={viewing.warscroll} href={viewing.href} />
        ) : (
          <p className="text-muted">No warscroll found for this unit.</p>
        )}
      </WarscrollSheet>
      <RoundDialog
        open={roundOpen}
        onOpenChange={setRoundOpen}
        state={state}
        setup={setup}
        suggestedUnderdog={underdogByScore(state)}
        onStart={(firstSide, underdog) => {
          dispatch({ t: 'round', first: firstSide, underdog });
          setRoundOpen(false);
        }}
      />
    </div>
  );
}

// -- status bar --------------------------------------------------------------------------------

const ICON_BTN =
  'flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-border bg-surface text-muted hover:text-text disabled:opacity-40';

function StatusBar({
  state,
  setup,
  fury,
  phase,
  peeking,
  setPeek,
  dispatch,
  children,
}: {
  state: GameState;
  setup: GameSetup;
  /** Show fury levels and rage dice (General's Handbook 2026-27). */
  fury: boolean;
  phase: Phase;
  peeking: boolean;
  setPeek: (p: Phase) => void;
  dispatch: (e: NewEvent) => void;
  /** The tab bar, kept in the sticky header so it stays reachable while scrolling. */
  children?: ReactNode;
}) {
  const opp = setup.opponentName || 'Opponent';
  const whose =
    state.active === 'me' ? 'Your turn' : state.active === 'opponent' ? `${opp}'s turn` : '';
  const strip = useRef<HTMLDivElement>(null);

  // Keep the current phase in view on a narrow screen.
  useEffect(() => {
    strip.current
      ?.querySelector('[aria-current="step"]')
      ?.scrollIntoView({ inline: 'center', block: 'nearest' });
  }, [state.phase]);

  return (
    <div className="sticky top-14 z-30 -mx-4 border-b border-border bg-bg/95 px-4 pt-2 backdrop-blur">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <div className="truncate text-xs text-muted">
            {setup.list.name} · {setup.list.armyName}
          </div>
          <div className="truncate font-display text-lg font-bold leading-tight">
            {state.over ? 'Battle over' : roundLabel(state)}
            {whose && (
              <span className={state.active === 'me' ? 'text-accent' : 'text-[var(--tone-blue)]'}>
                {' '}
                · {whose}
              </span>
            )}
          </div>
        </div>
        <div
          className="flex shrink-0 items-center rounded-md border border-border bg-surface"
          title="Command points"
        >
          <button
            type="button"
            onClick={() => dispatch({ t: 'cp', delta: -1 })}
            disabled={!state.cp || state.over}
            aria-label="Spend a command point"
            className="h-10 w-9 text-lg text-muted hover:text-text disabled:opacity-40"
          >
            −
          </button>
          <span className="min-w-11 text-center text-sm">
            <b className="font-display text-lg tabular-nums">{state.cp}</b> CP
          </span>
          <button
            type="button"
            onClick={() => dispatch({ t: 'cp', delta: 1 })}
            disabled={state.over}
            aria-label="Gain a command point"
            className="h-10 w-9 text-lg text-muted hover:text-text disabled:opacity-40"
          >
            +
          </button>
        </div>
      </div>
      {fury && (
        <div className="mt-1.5 grid grid-cols-3 gap-2">
          <Stepper
            label="Fury"
            title="Your fury level"
            value={state.fury.me}
            max={MAX_FURY}
            disabled={state.over}
            change={(delta) => dispatch({ t: 'fury', side: 'me', delta })}
          />
          <Stepper
            label="Rage"
            title="Your rage dice"
            value={state.rage}
            disabled={state.over}
            change={(delta) => dispatch({ t: 'rage', delta })}
          />
          <Stepper
            label={`${opp} fury`}
            title={`${opp}'s fury level`}
            value={state.fury.opponent}
            max={MAX_FURY}
            disabled={state.over}
            change={(delta) => dispatch({ t: 'fury', side: 'opponent', delta })}
            tone="text-[var(--tone-blue)]"
          />
        </div>
      )}
      <div
        ref={strip}
        className="-mx-1 mt-2 flex gap-1 overflow-x-auto px-1"
        role="group"
        aria-label="Phases (tap to look ahead)"
      >
        {ALL_PHASES.map((p) => {
          const current = p === state.phase && !state.over;
          const viewing = p === phase && peeking;
          return (
            <button
              key={p}
              type="button"
              onClick={() => setPeek(p)}
              aria-current={current ? 'step' : undefined}
              title={PHASE_LABEL[p]}
              className={`shrink-0 rounded-md px-2.5 py-1.5 text-sm font-semibold ${
                current
                  ? 'bg-accent text-accent-contrast'
                  : viewing
                    ? 'border border-accent text-text'
                    : 'border border-transparent text-muted hover:bg-surface-2 hover:text-text'
              }`}
            >
              {SHORT[p]}
            </button>
          );
        })}
      </div>
      {children}
    </div>
  );
}

/** A small − value + control for the fury row. */
function Stepper({
  label,
  title,
  value,
  max,
  disabled,
  change,
  tone = '',
}: {
  label: string;
  title: string;
  value: number;
  max?: number;
  disabled: boolean;
  change: (delta: number) => void;
  tone?: string;
}) {
  const b = 'h-8 w-8 text-base text-muted hover:text-text disabled:opacity-40';
  return (
    <div className="min-w-0" title={title}>
      <div className={`truncate text-[11px] font-semibold leading-4 ${tone || 'text-muted'}`}>
        {label}
      </div>
      <div className="flex items-center justify-between rounded-md border border-border bg-surface">
        <button
          type="button"
          onClick={() => change(-1)}
          disabled={disabled || value <= 0}
          aria-label={`Lower ${title.toLowerCase()}`}
          className={b}
        >
          −
        </button>
        <b className="min-w-5 text-center font-display tabular-nums">{value}</b>
        <button
          type="button"
          onClick={() => change(1)}
          disabled={disabled || (max !== undefined && value >= max)}
          aria-label={`Raise ${title.toLowerCase()}`}
          className={b}
        >
          +
        </button>
      </div>
    </div>
  );
}

// -- bottom bar: undo, score, next step --------------------------------------------------------

function NextBar({
  state,
  setup,
  dispatch,
  openRound,
  undo,
  redo,
  canUndo,
  canRedo,
  showScore,
}: {
  state: GameState;
  setup: GameSetup;
  dispatch: (e: NewEvent) => void;
  openRound: () => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  showScore: () => void;
}) {
  const step = nextStep(state);
  const opp = setup.opponentName || 'Opponent';
  let label = '';
  let onClick = () => {};
  if (step === 'phase') {
    onClick = () => dispatch({ t: 'next' });
    if (state.turn === 0) {
      label = state.first === 'me' ? 'Your turn' : `${opp}'s turn`;
    } else if (state.phase === 'endOfTurn') {
      label = state.active === 'me' ? `${opp}'s turn` : 'Your turn';
    } else {
      label = PHASE_LABEL[TURN_PHASES[TURN_PHASES.indexOf(state.phase) + 1]!];
    }
  } else if (step === 'round') {
    label = `Start battle round ${state.round + 1}`;
    onClick = openRound;
  } else if (step === 'end') {
    label = 'End the battle';
    onClick = () => {
      if (window.confirm('End the battle? You can still undo it.')) dispatch({ t: 'end' });
    };
  }

  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-bg/95 px-4 py-2.5 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center gap-2">
        <button
          type="button"
          onClick={undo}
          disabled={!canUndo}
          className={ICON_BTN}
          title="Undo (Ctrl+Z)"
          aria-label="Undo"
        >
          <svg
            viewBox="0 0 24 24"
            width="18"
            height="18"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="M9 14L4 9l5-5" />
            <path d="M4 9h11a5 5 0 010 10h-3" />
          </svg>
        </button>
        {canRedo && (
          <button
            type="button"
            onClick={redo}
            className={ICON_BTN}
            title="Redo (Ctrl+Shift+Z)"
            aria-label="Redo"
          >
            <svg
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M15 14l5-5-5-5" />
              <path d="M20 9H9a5 5 0 000 10h3" />
            </svg>
          </button>
        )}
        <button
          type="button"
          onClick={showScore}
          title="Score"
          aria-label={`Score: you ${total(state, 'me')}, ${opp} ${total(state, 'opponent')}`}
          className="h-11 shrink-0 rounded-md border border-border bg-surface px-3 font-display text-lg font-bold tabular-nums"
        >
          {total(state, 'me')} : {total(state, 'opponent')}
        </button>
        {state.over ? (
          <Link
            href="/play"
            className="flex h-11 flex-1 items-center justify-center rounded-md border border-border font-semibold hover:bg-surface-2"
          >
            Battle over · your games
          </Link>
        ) : (
          <button
            type="button"
            onClick={onClick}
            className="h-11 min-w-0 flex-1 truncate rounded-md bg-accent px-4 font-semibold text-accent-contrast"
          >
            {step === 'phase' ? 'Next: ' : ''}
            {label} →
          </button>
        )}
      </div>
    </div>
  );
}

// -- abilities ---------------------------------------------------------------------------------

function SectionList({
  groups,
  state,
  dispatch,
  usable,
  onView,
  empty,
  readOnly = false,
  startClosed = false,
}: {
  groups: { section: PlaySection; abilities: PlayAbility[] }[];
  state: GameState;
  dispatch: (e: NewEvent) => void;
  /** Show "Use" buttons (not while looking ahead at another phase). */
  usable: boolean;
  /** Open a unit's warscroll. */
  onView: (s: PlaySection) => void;
  empty: string;
  /** The opponent's abilities: plain cards, nothing to track. */
  readOnly?: boolean;
  /** Sections start folded (a long reference list). */
  startClosed?: boolean;
}) {
  const [closed, setClosed] = useState<Set<string>>(
    () => new Set(startClosed ? groups.map((g) => g.section.id) : []),
  );
  if (!groups.length) return <p className="py-6 text-center text-muted">{empty}</p>;
  return (
    <>
      {groups.map(({ section, abilities }) => {
        const open = !closed.has(section.id);
        return (
          <section key={section.id}>
            <div className="mb-2 flex items-center gap-2">
              <button
                type="button"
                aria-expanded={open}
                onClick={() =>
                  setClosed((s) => {
                    const n = new Set(s);
                    if (open) n.add(section.id);
                    else n.delete(section.id);
                    return n;
                  })
                }
                className="flex min-w-0 flex-1 items-baseline gap-2 text-left"
              >
                <svg
                  aria-hidden
                  viewBox="0 0 16 16"
                  width="12"
                  height="12"
                  fill="currentColor"
                  className={`shrink-0 self-center text-muted transition-transform ${open ? 'rotate-90' : ''}`}
                >
                  <path d="M5 3l6 5-6 5z" />
                </svg>
                <h2 className="font-display text-xl font-bold">{section.title}</h2>
                {section.subtitle && (
                  <span className="truncate text-sm text-muted">{section.subtitle}</span>
                )}
                <span className="ml-auto text-sm text-muted">{abilities.length}</span>
              </button>
              {section.warscroll && (
                <button
                  type="button"
                  onClick={() => onView(section)}
                  className="shrink-0 rounded-md border border-border px-2 py-1 text-xs text-muted hover:bg-surface-2 hover:text-text"
                >
                  Warscroll
                </button>
              )}
            </div>
            {open && (
              <div className="grid gap-3 md:grid-cols-2">
                {abilities.map((a) =>
                  readOnly ? (
                    <AbilityCard key={a.key} ability={a.ability} note={a.from} />
                  ) : (
                    <PlayCard key={a.key} a={a} state={state} dispatch={dispatch} usable={usable} />
                  ),
                )}
              </div>
            )}
          </section>
        );
      })}
    </>
  );
}

function PlayCard({
  a,
  state,
  dispatch,
  usable,
}: {
  a: PlayAbility;
  state: GameState;
  dispatch: (e: NewEvent) => void;
  usable: boolean;
}) {
  const used = isUsed(state, a.usageKey, a.limit);
  const tracked = !!a.limit || !!a.cost || !!a.rage || !!a.special;
  const short = a.cost !== undefined && a.cost > state.cp;
  const btn = (on: boolean) =>
    `rounded-md px-3 py-1.5 text-sm font-semibold ${
      on ? 'bg-accent text-accent-contrast disabled:opacity-40' : 'bg-surface-2 text-muted'
    }`;

  const use = (rage = 0) => {
    const fury: Partial<Record<Side, number>> = {};
    // "If your opponent's fury level is lower than yours, they must increase it by 1."
    if (a.rage?.bump && rage > 0 && state.fury.opponent < state.fury.me) fury.opponent = 1;
    // Fight Through the Pain: 1 fury level for each rage dice.
    if (a.special === 'pain') fury.me = -rage;
    dispatch({
      t: 'use',
      key: a.usageKey,
      cost: a.cost,
      ...(rage ? { rage } : {}),
      ...(Object.keys(fury).length ? { fury } : {}),
    });
  };

  let buttons: ReactNode = null;
  if (a.special === 'place') {
    buttons = used ? (
      <span className={btn(false)}>Used</span>
    ) : (
      <span className="flex flex-wrap justify-end gap-1.5">
        <button
          type="button"
          onClick={() =>
            dispatch({
              t: 'use',
              key: a.usageKey,
              gain: 2,
              ...(state.fury.me < MAX_FURY ? { fury: { me: 2 } } : {}),
            })
          }
          className={btn(true)}
        >
          Ignite Fury
        </button>
        <button type="button" onClick={() => use()} className={btn(true)}>
          Other / rolled 1
        </button>
      </span>
    );
  } else if (a.special === 'simmer') {
    buttons = <span className="text-xs text-muted">Done for you at the start of each round</span>;
  } else if (a.special === 'heat') {
    buttons = used ? (
      <span className={btn(false)}>Used</span>
    ) : (
      <span className="flex gap-1.5">
        {(['me', 'opponent'] as const).map((attacker) => (
          <button
            key={attacker}
            type="button"
            onClick={() =>
              dispatch({
                t: 'use',
                key: a.usageKey,
                setFury: attacker === 'me' ? { me: 1, opponent: 2 } : { me: 2, opponent: 1 },
              })
            }
            className={btn(true)}
          >
            {attacker === 'me' ? 'I’m the attacker' : 'I’m the defender'}
          </button>
        ))}
      </span>
    );
  } else if (a.rage) {
    // One button per number of rage dice you could spend (0 only when there's a use to record).
    const top = Math.min(a.rage.max, state.rage, MAX_FURY);
    const counts: number[] = [];
    for (let n = a.rage.min; n <= Math.max(top, a.rage.min); n++)
      if (n > 0 || a.limit || a.cost) counts.push(n);
    const cp = a.cost ? ` · ${a.cost} CP` : '';
    const multi = counts.filter((n) => n > 0).length > 1;
    const verb = a.special === 'pain' ? 'Spend' : 'Use with';
    buttons = used ? (
      <span className={btn(false)}>Used</span>
    ) : (
      <span className="flex flex-wrap items-center justify-end gap-1.5">
        {multi && <span className="text-xs text-muted">{verb}</span>}
        {counts.map((n) => (
          <button
            key={n}
            type="button"
            disabled={short || n > state.rage}
            onClick={() => use(n)}
            title={
              n > state.rage
                ? 'Not enough rage dice'
                : short
                  ? 'Not enough command points'
                  : undefined
            }
            className={btn(true)}
          >
            {n === 0 ? `Use${cp}` : `${multi ? '' : `${verb} `}${n} rage${cp}`}
          </button>
        ))}
      </span>
    );
  } else {
    buttons = (
      <button
        type="button"
        disabled={used || short}
        onClick={() => use()}
        title={short ? 'Not enough command points' : undefined}
        className={btn(!used)}
      >
        {used ? 'Used' : a.cost ? `Use · ${a.cost} CP` : 'Use'}
      </button>
    );
  }

  const footer = tracked ? (
    <div className="flex items-center justify-between gap-2 border-t border-border px-3 py-2">
      <span className="text-xs text-muted">
        {a.limit ? LIMIT_LABEL[a.limit] : ''}
        {a.limit && a.usageKey.startsWith('army:') ? ' (army)' : ''}
        {a.rage && state.rage === 0 && !used ? (a.limit ? ' · ' : '') + 'No rage dice' : ''}
      </span>
      {usable && !state.over && buttons}
    </div>
  ) : undefined;
  return <AbilityCard ability={a.ability} note={a.from} footer={footer} muted={used} />;
}

// -- opponent ----------------------------------------------------------------------------------

/** The opponent's list as a read-only play index (rebuilt when their list changes). */
function useOpponentIndex(ctx: BuilderContext, list: ListSnapshot | undefined) {
  const [index, setIndex] = useState<PlayIndex | null>(null);
  useEffect(() => {
    setIndex(null);
    if (!list) return;
    let live = true;
    Promise.all([
      loadCore(ctx.dataVersion),
      ...armySlugsFor(list).map((s) => loadArmy(s, ctx.dataVersion)),
    ])
      .then(([core, ...armies]) => live && setIndex(buildOpponentIndex(list, armies, core)))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [ctx.dataVersion, list]);
  return index;
}

type OpponentView = 'now' | 'army' | 'units';

/**
 * The opponent's army for reference: what they can do in this phase, their army rules, and their
 * units (warscrolls, destroyed). Nothing here is tracked except their destroyed units.
 */
function Opponent({
  list,
  index,
  now,
  alive,
  name,
  theirTurn,
  phase,
  state,
  dispatch,
  onView,
}: {
  list: ListSnapshot;
  index: PlayIndex | null;
  now: { section: PlaySection; abilities: PlayAbility[] }[];
  alive: (unitId: string) => boolean;
  name: string;
  theirTurn: boolean | null;
  phase: Phase;
  state: GameState;
  dispatch: (e: NewEvent) => void;
  onView: (s: PlaySection) => void;
}) {
  const [view, setView] = useState<OpponentView>('now');
  if (!index) return <p className="text-muted">Loading {name}&apos;s army…</p>;

  // Like your own tabs: a lore no one of theirs can cast or chant (prayers with no Priest left)
  // isn't listed.
  const army = index.sections
    .filter((s) => s.kind === 'army')
    .map((s) => ({ section: s, abilities: s.abilities.filter((a) => canUse(index, a, alive)) }))
    .filter((x) => x.abilities.length);
  const count = now.reduce((n, x) => n + x.abilities.length, 0);
  // "during deployment", "at the end of their turn", "in the hero phase of your turn".
  const whose = theirTurn === null ? '' : theirTurn ? 'their turn' : 'your turn';
  const when =
    phase === 'deployment'
      ? 'during deployment'
      : phase === 'startOfBattleRound'
        ? 'at the start of the battle round'
        : phase === 'startOfTurn'
          ? `at the start of ${whose}`
          : phase === 'endOfTurn'
            ? `at the end of ${whose}`
            : `in the ${PHASE_LABEL[phase].toLowerCase()}${whose && ` of ${whose}`}`;
  const pill = (v: OpponentView) =>
    `rounded-full px-3 py-1.5 text-sm font-semibold ${
      view === v ? 'bg-accent text-accent-contrast' : 'bg-surface-2 text-muted hover:text-text'
    }`;

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        <b className="text-text">{list.name}</b> · {list.armyName} · {list.points} pts. For
        reference only; change it under Units → Swap lists.
      </p>
      <div className="flex flex-wrap gap-1.5" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={view === 'now'}
          className={pill('now')}
          onClick={() => setView('now')}
        >
          This phase{count ? ` (${count})` : ''}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={view === 'army'}
          className={pill('army')}
          onClick={() => setView('army')}
        >
          Army rules
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={view === 'units'}
          className={pill('units')}
          onClick={() => setView('units')}
        >
          Units
        </button>
      </div>

      {view === 'now' && (
        <>
          <p className="text-sm text-muted">
            What {name} can do {when}
            {theirTurn === false ? ': reactions to watch for.' : '.'} Core rules (Unbind, Redeploy…)
            aren&apos;t listed.
          </p>
          <SectionList
            key={`${state.round}-${state.turn}-${phase}`}
            groups={now}
            state={state}
            dispatch={dispatch}
            usable={false}
            readOnly
            onView={onView}
            empty={`Nothing from their army ${when}.`}
          />
        </>
      )}
      {view === 'army' && (
        <SectionList
          groups={army}
          state={state}
          dispatch={dispatch}
          usable={false}
          readOnly
          startClosed
          onView={onView}
          empty="No army rules found."
        />
      )}
      {view === 'units' && (
        <div className="space-y-6">
          <UnitSections
            index={index}
            state={state}
            dispatch={dispatch}
            onView={onView}
            title={`${name}'s units`}
            note="Tap a unit for its warscroll. Destroyed units' abilities leave the This phase list."
            showPicks
          />
          {index.missing.length > 0 && (
            <p className="text-sm text-[var(--tone-orange)]">
              No warscroll found for: {index.missing.join(', ')}.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

// -- units -------------------------------------------------------------------------------------

function Units({
  index,
  state,
  dispatch,
  showCore,
  setShowCore,
  unusable,
  onView,
}: {
  index: PlayIndex;
  state: GameState;
  dispatch: (e: NewEvent) => void;
  showCore: boolean;
  setShowCore: (on: boolean) => void;
  /** Names of abilities hidden because no unit can use them. */
  unusable: string[];
  /** Open a unit's warscroll. */
  onView: (s: PlaySection) => void;
}) {
  return (
    <div className="space-y-6">
      <UnitSections
        index={index}
        state={state}
        dispatch={dispatch}
        onView={onView}
        title="Your units"
        note="A destroyed unit's abilities are hidden from every phase, and so are abilities only it could use (Unbind when your last Wizard dies)."
      />

      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={showCore}
          onChange={(e) => setShowCore(e.target.checked)}
          className="h-5 w-5 accent-[var(--accent)]"
        />
        Show core rules (Run, Shoot, commands, Unbind…) in each phase
      </label>

      {unusable.length > 0 && (
        <p className="text-sm text-muted">
          Hidden because no unit on the battlefield has the keywords they need:{' '}
          {unusable.join(', ')}.
        </p>
      )}
    </div>
  );
}

/** Show your list as a QR code; add, change or remove the opponent's. */
function SwapLists({
  ctx,
  setup,
  setOpponentList,
}: {
  ctx: BuilderContext;
  setup: GameSetup;
  setOpponentList: (list: ListSnapshot | null) => void;
}) {
  const [sharing, setSharing] = useState<string | null | false>(false);
  const [noLink, setNoLink] = useState(false);
  const showMine = async () => {
    setSharing(null);
    // Games started before share codes were kept: share the saved list, if it's still there.
    const code = setup.list.shareCode;
    const saved = code ? null : await getList(setup.list.listId).catch(() => undefined);
    if (code) setSharing(linkFor(code));
    else if (saved) setSharing(await shareLink(saved.roster));
    else {
      setSharing(false);
      setNoLink(true);
    }
  };
  return (
    <section className="space-y-3 rounded-xl border border-border bg-surface p-3">
      <h2 className="font-display text-lg font-bold">Swap lists</h2>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ListSummary list={setup.list} />
        <button
          type="button"
          onClick={showMine}
          className="shrink-0 rounded-md border border-border bg-surface px-3 py-2 text-sm hover:bg-surface-2"
        >
          Show my list
        </button>
      </div>
      {noLink && (
        <p className="text-sm text-muted">
          This list is no longer in My lists, so there&apos;s no link to show.
        </p>
      )}
      <div className="space-y-2">
        <h3 className="font-semibold">{setup.opponentName || 'Opponent'}&apos;s list</h3>
        <OpponentList ctx={ctx} value={setup.opponentList ?? null} onChange={setOpponentList} />
      </div>
      <ShareSheet
        open={sharing !== false}
        onClose={() => setSharing(false)}
        title="My list"
        link={sharing || null}
      />
    </section>
  );
}

/** A list's units (Mark destroyed) and manifestations (On the battlefield). */
function UnitSections({
  index,
  state,
  dispatch,
  onView,
  title,
  note,
  showPicks = false,
}: {
  index: PlayIndex;
  state: GameState;
  dispatch: (e: NewEvent) => void;
  onView: (s: PlaySection) => void;
  title: string;
  note: string;
  /** Add each unit's enhancements and other picks to its subtitle. */
  showPicks?: boolean;
}) {
  const withPicks = (s: PlaySection): PlaySection => {
    if (!showPicks) return s;
    const picks = [...new Set(s.abilities.flatMap((a) => (a.from ? [a.from] : [])))];
    return picks.length
      ? { ...s, subtitle: [s.subtitle, ...picks].filter(Boolean).join(' · ') }
      : s;
  };
  const units = index.sections.filter((s) => s.kind === 'unit');
  const manifestations = index.sections.filter((s) => s.kind === 'manifestation');
  const row = 'flex items-center justify-between gap-3 px-3 py-2.5';
  return (
    <>
      <section className="overflow-hidden rounded-xl border border-border bg-surface">
        <h2 className="border-b border-border bg-surface-2 px-3 py-2 font-display text-lg font-bold">
          {title}
        </h2>
        <p className="border-b border-border px-3 py-2 text-sm text-muted">{note}</p>
        <ul className="divide-y divide-border">
          {units.map((s) => {
            const destroyed = unitStatus(state, s.unitId!) === 'destroyed';
            return (
              <li key={s.id} className={row}>
                <UnitName section={withPicks(s)} onView={onView} struck={destroyed} />
                <button
                  type="button"
                  onClick={() =>
                    dispatch({
                      t: 'unit',
                      id: s.unitId!,
                      status: destroyed ? 'active' : 'destroyed',
                    })
                  }
                  className={`shrink-0 rounded-md border px-2.5 py-1.5 text-sm ${
                    destroyed
                      ? 'border-[var(--tone-red)] text-[var(--tone-red)]'
                      : 'border-border hover:bg-surface-2'
                  }`}
                >
                  {destroyed ? 'Destroyed · undo' : 'Mark destroyed'}
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      {manifestations.length > 0 && (
        <section className="overflow-hidden rounded-xl border border-border bg-surface">
          <h2 className="border-b border-border bg-surface-2 px-3 py-2 font-display text-lg font-bold">
            Manifestations
          </h2>
          <p className="border-b border-border px-3 py-2 text-sm text-muted">
            Turn one on when it's summoned to see its abilities.
          </p>
          <ul className="divide-y divide-border">
            {manifestations.map((s) => {
              const on = unitStatus(state, s.unitId!, 'off') === 'active';
              return (
                <li key={s.id} className={row}>
                  <UnitName section={s} onView={onView} />
                  <label className="flex shrink-0 items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={on}
                      onChange={() =>
                        dispatch({ t: 'unit', id: s.unitId!, status: on ? 'off' : 'active' })
                      }
                      className="h-5 w-5 accent-[var(--accent)]"
                    />
                    On the battlefield
                  </label>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </>
  );
}

/** A unit's name and Move, tapping it opens the warscroll. */
function UnitName({
  section: s,
  onView,
  struck,
}: {
  section: PlaySection;
  onView: (s: PlaySection) => void;
  struck?: boolean;
}) {
  const move = s.warscroll?.stats.move;
  return (
    <button
      type="button"
      onClick={() => onView(s)}
      className="flex min-w-0 flex-1 items-center gap-3 rounded-md text-left hover:text-link"
    >
      <span
        title="Move"
        className="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-full border-2 border-accent leading-none"
      >
        <span className="font-display text-sm font-bold">{move || '–'}</span>
        <span className="text-[8px] font-semibold uppercase tracking-wide text-muted">Move</span>
      </span>
      <span className={`min-w-0 ${struck ? 'text-muted line-through' : ''}`}>
        <span className="block truncate font-semibold underline-offset-2 hover:underline">
          {s.title}
        </span>
        {s.subtitle && <span className="block truncate text-xs text-muted">{s.subtitle}</span>}
      </span>
    </button>
  );
}
