/**
 * What a list builder option does, so nobody picks blind: battle formations, lores, enhancements
 * (artefacts, heroic traits...), battle tactic cards and Regiments of Renown, looked up by the
 * entry id the engine offers them under. Built from the same display data as the rules pages
 * (`/data/army/<slug>.json` and `/data/core.json`).
 */
import type {
  Army,
  BattleTacticCard,
  Core,
  Option,
  RegimentOfRenown,
  Unit,
} from '@aos/aos-data/schema';
import { withBase } from '../base-path';
import type { UnitIndex } from './types';

/** A manifestation a lore summons, with where its full warscroll page is. */
export interface SummonedUnit {
  unit: Unit;
  href: string;
}

export type Detail =
  | { kind: 'option'; option: Option; summons: SummonedUnit[] }
  | { kind: 'tactic'; card: BattleTacticCard }
  | { kind: 'renown'; regiment: RegimentOfRenown };

export type DetailIndex = Map<string, Detail>;

/**
 * Index every option in the given armies (the list's army first, then its parent faction) and
 * the game-wide rules. The first army to list an id wins.
 */
export function buildDetailIndex(armies: Army[], core: Core): DetailIndex {
  const out: DetailIndex = new Map();
  const set = (id: string, d: Detail) => {
    if (!out.has(id)) out.set(id, d);
  };

  // Manifestations by name: the army's own first, then the universal ones.
  const summonable = new Map<string, SummonedUnit>();
  for (const a of armies)
    for (const u of a.units)
      if (!summonable.has(u.name))
        summonable.set(u.name, { unit: u, href: `/army/${a.slug}/unit/${u.slug}` });
  for (const u of core.manifestations)
    if (!summonable.has(u.name)) summonable.set(u.name, { unit: u, href: `/rules/unit/${u.slug}` });
  const option = (o: Option): Detail => ({
    kind: 'option',
    option: o,
    summons: o.manifestations.map((n) => summonable.get(n)).filter((s): s is SummonedUnit => !!s),
  });

  for (const a of armies) {
    for (const o of [...a.formations, ...a.spellLores, ...a.prayerLores, ...a.manifestationLores])
      set(o.id, option(o));
    for (const t of a.enhancements)
      for (const g of t.groups) for (const o of g.options) set(o.id, option(o));
  }
  for (const o of core.manifestationLores) set(o.id, option(o));
  for (const card of core.battleTacticCards)
    for (const id of card.entryIds ?? []) set(id, { kind: 'tactic', card });
  for (const regiment of core.regimentsOfRenown) set(regiment.id, { kind: 'renown', regiment });
  return out;
}

const cache = new Map<string, Promise<unknown>>();

function load<T>(path: string, version: string): Promise<T> {
  const url = withBase(`${path}?v=${encodeURIComponent(version)}`);
  let p = cache.get(url);
  if (!p) {
    p = fetch(url).then((r) => {
      if (!r.ok) throw new Error(`Couldn't load ${path} (${r.status})`);
      return r.json();
    });
    p.catch(() => cache.delete(url));
    cache.set(url, p);
  }
  return p as Promise<T>;
}

/** An army's display data (warscrolls, options). Cached per page load. */
export const loadArmy = (slug: string, version: string) =>
  load<Army>(`/data/army/${slug}.json`, version);

/** Which army holds each warscroll, and casters' levels. Cached per page load. */
export const loadUnitIndex = (version: string) => load<UnitIndex>('/data/unit-index.json', version);

/** Game-wide display data. Cached per page load. */
export const loadCore = (version: string) => load<Core>('/data/core.json', version);

/** The detail index for a list of the given army (and its parent faction, for Armies of Renown). */
export async function loadDetailIndex(slugs: string[], version: string): Promise<DetailIndex> {
  const [core, ...armies] = await Promise.all([
    loadCore(version),
    ...slugs.map((s) => loadArmy(s, version)),
  ]);
  return buildDetailIndex(armies, core);
}
