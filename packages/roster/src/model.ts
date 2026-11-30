/**
 * The saved roster: plain JSON, no derived data. Everything else (categories, costs, errors)
 * is recomputed from the catalogue by the engine, so a roster survives data updates as long as
 * the entry ids still exist.
 */

export interface Roster {
  id: string;
  name: string;
  gameSystemId: string;
  /** Cost limits by cost type id (e.g. `{ points: 2000 }`). */
  costLimits: Record<string, number>;
  forces: Force[];
}

export interface Force {
  id: string;
  /** Force entry id (force entries live in the game system). */
  entryId: string;
  /** Catalogue the force draws its units from. */
  catalogueId: string;
  selections: Selection[];
  forces: Force[];
}

export interface Selection {
  id: string;
  /**
   * The entry this selection instantiates, as a child of its parent's definition: an entry
   * link's id, or an inline entry's id. Groups in between are found by searching.
   */
  entryId: string;
  /** How many (models in a unit, usually 1 for units and upgrades). */
  number: number;
  selections: Selection[];
}

export function newId(): string {
  const c = globalThis.crypto;
  // randomUUID only exists in secure contexts (https, localhost); a LAN address over http has
  // getRandomValues only.
  if (typeof c.randomUUID === 'function') return c.randomUUID();
  const b = c.getRandomValues(new Uint8Array(16));
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}
