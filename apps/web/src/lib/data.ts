/**
 * Build-time access to the generated game data (packages/aos-data/generated).
 * Server-only: uses the filesystem. Results are memoised per process.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Army, Core, GrandAlliance, Manifest, RosterIndex, Unit } from '@aos/aos-data/schema';
import type { BuilderContext, UnitIndex } from './builder/types';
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
  // Season rules ("fury level", "rage dice"): bold in faction rules text.
  for (const n of core.coreAbilities.notes)
    if (n.group === 'season') entries[n.name.toLowerCase()] ??= { name: n.name, text: n.text };
  // Core abilities, so ^^Run^^ or ^^Fight^^ in rules text explains itself. The current season's
  // version wins over an older one in the upstream data (Activate Place of Power).
  for (const { group, ability: a } of core.coreAbilities.abilities) {
    const who = a.declare ?? a.usedBy;
    const key = a.name.toLowerCase();
    if (group === 'season') delete entries[key];
    entries[key] ??= {
      name: a.cost ? `${a.name} (${a.cost} CP)` : a.name,
      text: `${
        who
          ? `${who}
`
          : ''
      }${a.effect}`,
    };
  }
  return entries;
}

// -- List builder -------------------------------------------------------------------------------

export const getRosterIndex = () => load<RosterIndex>('roster/index.json');

/** Engine data files served to the browser (`/data/roster/<name>`). */
export function getRosterFileNames(): string[] {
  return readdirSync(join(DIR, 'roster')).filter((f) => f.endsWith('.json'));
}

export function readGeneratedFile(path: string): string {
  return readFileSync(join(DIR, path), 'utf8');
}

/**
 * Which army file holds each warscroll (base factions win over Armies of Renown), and the
 * wizard / priest level of each caster, by entry id.
 */
export function getUnitIndex(): UnitIndex {
  const out: UnitIndex = { armies: {}, casters: {} };
  const armies = [...getAllArmies()].sort(
    (a, b) => Number(a.kind !== 'faction') - Number(b.kind !== 'faction'),
  );
  for (const a of armies)
    for (const u of a.units) {
      if (out.armies[u.id]) continue;
      out.armies[u.id] = a.slug;
      if (u.wizard || u.priest) out.casters[u.id] = { wizard: u.wizard, priest: u.priest };
    }
  return out;
}

/** What the builder screens need to know before loading any army's engine data. */
export function getBuilderContext(): BuilderContext {
  return {
    armies: getManifest().armies.map((a) => ({
      id: a.id,
      slug: a.slug,
      name: a.name,
      kind: a.kind,
      grandAlliance: a.grandAlliance,
      parent: a.parent,
      legends: a.legends,
    })),
    index: getRosterIndex(),
    renownPoints: Object.fromEntries(
      getCore()
        .regimentsOfRenown.filter((r) => r.points !== undefined)
        .map((r) => [r.name, r.points!]),
    ),
    dataVersion: getManifest().generatedAt,
  };
}
