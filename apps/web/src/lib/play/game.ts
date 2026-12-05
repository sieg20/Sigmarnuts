/**
 * The game state, computed from the setup and the event log. Pure: the same events always give
 * the same state, so undo is "drop the last event" and nothing needs resetting by hand.
 *
 * Battle flow: deployment (round 0) -> for each battle round 1..5: start of battle round (who
 * goes first, command points) -> two turns of start of turn, hero, movement, shooting, charge,
 * combat, end of turn -> the next round, or the end of the battle after round 5.
 */
import type { Phase } from '@aos/aos-data/schema';
import type { Limit } from './abilities';
import type { GameEvent, GameSetup, Side, UnitStatus, When } from './types';

export const ROUNDS = 5;

export const TURN_PHASES: Phase[] = [
  'startOfTurn',
  'hero',
  'movement',
  'shooting',
  'charge',
  'combat',
  'endOfTurn',
];

/** Every phase, in battle order (the phase strip). */
export const ALL_PHASES: Phase[] = ['deployment', 'startOfBattleRound', ...TURN_PHASES];

/** Command points each battle round, before the extras. */
export const BASE_CP = 4;

/** Fury levels go from 0 to 7. */
export const MAX_FURY = 7;
const clampFury = (n: number) => Math.min(MAX_FURY, Math.max(0, n));

export interface GameState extends When {
  /** Who takes the first turn this round (null before round 1). */
  first: Side | null;
  underdog: Side | null;
  /** Whose turn it is (null in deployment and at the start of a battle round). */
  active: Side | null;
  /** Your command points. */
  cp: number;
  /** Fury level per side (General's Handbook 2026-27; stays 0 in other battle packs). */
  fury: Record<Side, number>;
  /** Your rage dice. */
  rage: number;
  /** Victory points per side and round (index 0 = round 1). */
  vp: Record<Side, number[]>;
  /** Uses of each ability (by usage key), with when they happened. */
  used: Map<string, When[]>;
  /** Battle tactic tiers completed: `tacticKey(...)` -> when. */
  tactics: Map<string, When>;
  units: Map<string, UnitStatus>;
  over: boolean;
}

export const other = (s: Side): Side => (s === 'me' ? 'opponent' : 'me');

export function initialState(): GameState {
  return {
    round: 0,
    turn: 0,
    phase: 'deployment',
    first: null,
    underdog: null,
    active: null,
    cp: 0,
    fury: { me: 0, opponent: 0 },
    rage: 0,
    vp: { me: Array(ROUNDS).fill(0), opponent: Array(ROUNDS).fill(0) },
    used: new Map(),
    tactics: new Map(),
    units: new Map(),
    over: false,
  };
}

/** What "Next" does from here. */
export type Step = 'phase' | 'round' | 'end' | null;

export function nextStep(s: GameState): Step {
  if (s.over) return null;
  if (s.round === 0) return 'round';
  if (s.turn === 2 && s.phase === 'endOfTurn') return s.round >= ROUNDS ? 'end' : 'round';
  return 'phase';
}

/** Command points for a new battle round. */
export function roundCp(setup: GameSetup, underdog: Side | null): number {
  return BASE_CP + (underdog === 'me' ? 1 : 0) + (setup.extraCp ? 1 : 0);
}

/** The underdog by score so far: the side with fewer victory points (none when level). */
export function underdogByScore(s: GameState): Side | null {
  const me = total(s, 'me');
  const opp = total(s, 'opponent');
  return me === opp ? null : me < opp ? 'me' : 'opponent';
}

/** Where a completed tactic tier is kept (both players can hold the same card). */
export const tacticKey = (side: Side, card: string, tier: string) =>
  `${side === 'opponent' ? 'opp:' : ''}${card}:${tier}`;

export const total = (s: GameState, side: Side) => s.vp[side].reduce((a, b) => a + b, 0);

const when = (s: GameState): When => ({ round: s.round, turn: s.turn, phase: s.phase });

function apply(setup: GameSetup, s: GameState, e: GameEvent): GameState {
  switch (e.t) {
    case 'round': {
      const round = s.round + 1;
      return {
        ...s,
        round,
        turn: 0,
        phase: 'startOfBattleRound',
        first: e.first,
        underdog: e.underdog,
        active: null,
        cp: roundCp(setup, e.underdog),
        // Simmering Rage: unspent rage dice are lost, and you gain your fury level in new ones.
        rage: s.fury.me,
      };
    }
    case 'next': {
      if (nextStep(s) !== 'phase') return s;
      if (s.turn === 0) return { ...s, turn: 1, phase: 'startOfTurn', active: s.first };
      const i = TURN_PHASES.indexOf(s.phase);
      if (i < TURN_PHASES.length - 1) return { ...s, phase: TURN_PHASES[i + 1]! };
      return { ...s, turn: 2, phase: 'startOfTurn', active: other(s.first!) };
    }
    case 'use': {
      const used = new Map(s.used);
      used.set(e.key, [...(used.get(e.key) ?? []), when(s)]);
      const fury = e.setFury ? { ...e.setFury } : { ...s.fury };
      for (const side of ['me', 'opponent'] as const)
        fury[side] = clampFury(fury[side] + (e.fury?.[side] ?? 0));
      return {
        ...s,
        used,
        cp: Math.max(0, s.cp - (e.cost ?? 0)),
        rage: Math.max(0, s.rage - (e.rage ?? 0) + (e.gain ?? 0)),
        fury,
      };
    }
    case 'cp':
      return { ...s, cp: Math.max(0, s.cp + e.delta) };
    case 'fury':
      return { ...s, fury: { ...s.fury, [e.side]: clampFury(s.fury[e.side] + e.delta) } };
    case 'rage':
      return { ...s, rage: Math.max(0, s.rage + e.delta) };
    case 'vp': {
      const i = Math.min(Math.max(s.round, 1), ROUNDS) - 1;
      const list = [...s.vp[e.side]];
      list[i] = Math.max(0, list[i]! + e.delta);
      return { ...s, vp: { ...s.vp, [e.side]: list } };
    }
    case 'tactic': {
      const tactics = new Map(s.tactics);
      const k = tacticKey(e.side ?? 'me', e.card, e.tier);
      if (tactics.has(k)) tactics.delete(k);
      else tactics.set(k, when(s));
      return { ...s, tactics };
    }
    case 'unit': {
      const units = new Map(s.units);
      units.set(e.id, e.status);
      return { ...s, units };
    }
    case 'end':
      return { ...s, over: true };
  }
}

export function replay(setup: GameSetup, events: GameEvent[]): GameState {
  return events.reduce((s, e) => apply(setup, s, e), initialState());
}

/** Whether a use at `w` still counts now, for a given limit. */
function counts(limit: Limit, w: When, now: When): boolean {
  switch (limit) {
    case 'oncePerBattle':
      return true;
    case 'oncePerBattleRound':
      return w.round === now.round;
    case 'oncePerTurn':
      return w.round === now.round && w.turn === now.turn;
    case 'oncePerPhase':
      return w.round === now.round && w.turn === now.turn && w.phase === now.phase;
  }
}

/** Has an ability with this limit been used up (as of now)? */
export function isUsed(s: GameState, usageKey: string, limit: Limit | undefined): boolean {
  if (!limit) return false;
  return (s.used.get(usageKey) ?? []).some((w) => counts(limit, w, s));
}

export const unitStatus = (s: GameState, id: string, fallback: UnitStatus = 'active') =>
  s.units.get(id) ?? fallback;

export const roundLabel = (s: GameState) => (s.round === 0 ? 'Deployment' : `Round ${s.round}`);
