/**
 * Build-time access to the generated game data (packages/aos-data/generated).
 * Server-only: uses the filesystem. Results are memoised per process.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Army, Core, GrandAlliance, Manifest, Unit } from '@aos/aos-data/schema';
import type { Glossary } from './glossary';

const DIR = join(process.cwd(), '../../packages/aos-data/generated');

const cache = new Map<string, unknown>();
function load<T>(file: string): T {
  if (!cache.has(file)) cache.set(file, JSON.parse(readFileSync(join(DIR, file), 'utf8')));
  return cache.get(file) as T;
}

export const getManifest = () => load<Manifest>('manifest.json');
export const getCore = () => load<Core>('core.json');

export function getArmy(slug: string): Army | undefined {
  if (!getManifest().armies.some((a) => a.slug === slug)) return undefined;
  return load<Army>(`armies/${slug}.json`);
}

export function getAllArmies(): Army[] {
  return getManifest().armies.map((a) => getArmy(a.slug)!);
}

export function getUnit(
  armySlug: string,
  unitSlug: string,
): { army: Army; unit: Unit } | undefined {
  const army = getArmy(armySlug);
  const unit = army?.units.find((u) => u.slug === unitSlug);
  return army && unit ? { army, unit } : undefined;
}

export const GRAND_ALLIANCES: GrandAlliance[] = ['Order', 'Chaos', 'Death', 'Destruction'];

/** Factions grouped by grand alliance, each with its Armies of Renown. */
export function getFactionTree() {
  const armies = getManifest().armies;
  return GRAND_ALLIANCES.map((ga) => ({
    grandAlliance: ga,
    factions: armies
      .filter((a) => a.kind === 'faction' && a.grandAlliance === ga)
      .map((f) => ({ ...f, armiesOfRenown: armies.filter((a) => a.parent === f.slug) })),
  }));
}

/** Rules text the client needs for tooltips (keyword abilities + weapon/terrain glossary). */
export function getGlossary(): Glossary {
  const core = getCore();
  const entries: Glossary = {};
  for (const k of core.keywordAbilities) {
    for (const kw of k.ability.name === 'Guarded Hero' ? [] : k.keywords) {
      entries[kw.toLowerCase()] = { name: k.ability.name, text: k.ability.effect };
    }
    if (!k.keywords.length) {
      entries[k.ability.name.toLowerCase()] ??= { name: k.ability.name, text: k.ability.effect };
    }
  }
  for (const r of core.rules) entries[r.name.toLowerCase()] = { name: r.name, text: r.text };
  return entries;
}
