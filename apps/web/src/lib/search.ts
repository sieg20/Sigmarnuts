/** A search index entry (short keys keep the index small). */
export interface SearchDoc {
  id: string;
  /** Name */
  n: string;
  /** Type label, e.g. Warscroll, Faction, Heroic Trait */
  t: string;
  /** Subtitle, e.g. the army name */
  s: string;
  /** URL */
  u: string;
  /** Keywords (units) */
  k?: string;
  /** Extra searchable text (ability names, objective names...) */
  x?: string;
}
