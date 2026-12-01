import type { GrandAlliance, RosterIndex } from '@aos/aos-data/schema';
import type { Roster } from '@aos/roster';

/** An army as the builder screens see it (from the manifest). */
export interface BuilderArmy {
  /** Catalogue id. */
  id: string;
  slug: string;
  name: string;
  kind: 'faction' | 'armyOfRenown';
  grandAlliance?: GrandAlliance;
  parent?: string;
  legends: boolean;
}

/** Server-provided context shared by the builder screens. */
export interface BuilderContext {
  armies: BuilderArmy[];
  index: RosterIndex;
  /** Regiment of Renown points by name, for the picker (the engine knows them too). */
  renownPoints: Record<string, number>;
  /** Changes whenever the data is rebuilt; part of data URLs so caches never mix versions. */
  dataVersion: string;
}

/** A saved list: the roster plus a summary so "My lists" doesn't need to load the engine. */
export interface SavedList {
  id: string;
  roster: Roster;
  createdAt: number;
  updatedAt: number;
  summary: {
    armyName: string;
    battlePack: string;
    points: number;
    limit: number;
    errors: number;
  };
}

/** Casting / chanting level from a warscroll's WIZARD (n) / PRIEST (n) keyword. */
export interface CasterLevel {
  wizard?: number;
  priest?: number;
}

/** What the builder knows about every warscroll, by entry id (`/data/unit-index.json`). */
export interface UnitIndex {
  /** Which army file holds the warscroll (its slug). */
  armies: Record<string, string>;
  /** Wizards and priests only. */
  casters: Record<string, CasterLevel>;
}

/** Points are the "points" cost type in the AoS game system. */
export const POINTS = 'points';
