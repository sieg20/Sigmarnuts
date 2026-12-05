/**
 * Play mode data: a game is its setup (with a copy of the list) plus an append-only event log.
 * The current state is a pure fold over the events (`game.ts`), so undo is "drop the last event"
 * and once-per limits reset by themselves.
 */
import type { Phase } from '@aos/aos-data/schema';

export type Side = 'me' | 'opponent';

/** A pick inside the list: the ids it can be found under (its link id, then its entry id). */
export type PickIds = string[];

export interface SnapshotUnit {
  /** Selection id in the list (stable for the game). */
  id: string;
  /** Warscroll id (the entry's own id). */
  entryId: string;
  name: string;
  /** Which army file holds the warscroll (from the unit index), if any. */
  armySlug?: string;
  models: number;
  general: boolean;
  /** "Regiment 1", "Auxiliary Units", a Regiment of Renown's name, or "Army". */
  force: string;
  /** Enhancements and other picks on the unit. */
  picks: PickIds[];
}

/**
 * The list as it was when the game started. Plain data, no engine: a game opens fast and editing
 * the list later doesn't change it.
 */
export interface ListSnapshot {
  listId: string;
  name: string;
  /** Catalogue id. */
  armyId: string;
  armySlug: string;
  /** The parent faction's slug, for an Army of Renown. */
  parentSlug?: string;
  armyName: string;
  battlePackId: string;
  battlePackName: string;
  points: number;
  /** Army-wide picks: battle formation, lores, battle tactic cards, configuration. */
  picks: PickIds[];
  /** Regiments of Renown (force entry ids). */
  renown: string[];
  units: SnapshotUnit[];
  /** The list's share code (`share.ts`), so it can be shown as a link or QR code mid-game. */
  shareCode?: string;
}

export interface GameSetup {
  list: ListSnapshot;
  /** The opponent's list, if they shared it: read-only, for reference. */
  opponentList?: ListSnapshot;
  opponentName: string;
  /** The opponent has more auxiliary units: 1 extra command point each battle round. */
  extraCp: boolean;
}

/** Where in the battle something happened. */
export interface When {
  round: number;
  /** 0: before the turns (deployment, start of battle round); 1 or 2: the turn in the round. */
  turn: number;
  phase: Phase;
}

export type GameEvent = { at: number } & (
  | { t: 'round'; first: Side; underdog: Side | null }
  | { t: 'next' }
  | {
      t: 'use';
      key: string;
      cost?: number;
      /** Rage dice spent. */
      rage?: number;
      /** Rage dice gained (Ignite Fury). */
      gain?: number;
      /** Fury level changes it caused (an opponent catching up, Fight Through the Pain). */
      fury?: Partial<Record<Side, number>>;
      /** Fury levels it set (Raising the Heat). */
      setFury?: Record<Side, number>;
    }
  | { t: 'cp'; delta: number }
  | { t: 'fury'; side: Side; delta: number }
  | { t: 'rage'; delta: number }
  | { t: 'vp'; side: Side; delta: number }
  /** A battle tactic tier completed (or un-ticked); `side` absent in games before slice 2b. */
  | { t: 'tactic'; card: string; tier: string; side?: Side }
  | { t: 'unit'; id: string; status: UnitStatus }
  | { t: 'end' }
);

/** Distributive Omit, so each event shape keeps its own fields. */
export type NewEvent = GameEvent extends infer E
  ? E extends unknown
    ? Omit<E, 'at'>
    : never
  : never;

/** "off": a manifestation that isn't on the battlefield. */
export type UnitStatus = 'active' | 'destroyed' | 'off';

export interface SavedGame {
  id: string;
  createdAt: number;
  updatedAt: number;
  setup: GameSetup;
  events: GameEvent[];
}
