import type { Catalogue, Dataset, Profile, ResolvedEntry, SelectionEntry } from '@aos/bsdata';
import type { Ability, Army, GrandAlliance, Option, OptionTable, Unit } from '../schema.ts';
import { cleanName, slugify } from '../text.ts';
import { isAbilityProfile, toAbility } from './abilities.ts';
import { RegimentOptionResolver } from './regiments.ts';
import { extractUnit } from './units.ts';

/** Shared groups that belong to Path to Glory or are handled elsewhere. */
const SKIP_GROUPS = [
  /^Battle Wounds/i,
  /^Paths$/i,
  /^Scars of War/i,
  /^Battle Formations/i,
  /^(Spell|Prayer|Manifestation) Lores$/i,
];

const LORE_KIND = {
  spellLores: /^Spell Lores$/i,
  prayerLores: /^Prayer Lores$/i,
  manifestationLores: /^Manifestation Lores$/i,
} as const;

export interface ExtractContext {
  ds: Dataset;
  warnings: string[];
}

export type Entryish = SelectionEntry | ResolvedEntry;

export function pts(e: Entryish): number | undefined {
  return e.costs.find((c) => c.typeId === 'points')?.value;
}

/**
 * Collect every ability profile beneath an entry (inline children, groups and links), stopping at
 * unit entries, which are reported separately (e.g. manifestations summoned by a lore).
 */
export function collectDeep(
  ctx: ExtractContext,
  fileId: string,
  root: Entryish,
): { abilities: Ability[]; units: ResolvedEntry[] } {
  const abilities: Ability[] = [];
  const units: ResolvedEntry[] = [];
  const seen = new Set<string>();
  const addProfile = (p: Profile) => {
    if (!isAbilityProfile(p) || seen.has(p.id)) return;
    seen.add(p.id);
    abilities.push(toAbility(p));
  };
  const visited = new Set<string>();
  const walk = (e: Entryish) => {
    const key = `${e.id}:${'link' in e && e.link ? e.link.id : ''}`;
    if (visited.has(key)) return;
    visited.add(key);
    e.profiles.forEach(addProfile);
    for (const il of e.infoLinks) {
      const t = ctx.ds.resolveInfoLink(fileId, il);
      if (t && 'typeName' in t) addProfile(t);
    }
    for (const child of ctx.ds.children(fileId, e)) {
      if (child.kind === 'selectionEntry' && (child as SelectionEntry).type === 'unit') {
        units.push(child);
        continue;
      }
      walk(child);
    }
  };
  walk(root);
  return { abilities, units };
}

function restrictionsOf(e: Entryish): string | undefined {
  return e.rules.find((r) => /restriction/i.test(r.name))?.description || undefined;
}

export function toOption(
  ctx: ExtractContext,
  fileId: string,
  e: Entryish,
  inherited?: string,
  parentHidden = false,
): Option {
  const { abilities, units } = collectDeep(ctx, fileId, e);
  return {
    id: e.id,
    name: e.name,
    points: pts(e) || undefined,
    abilities,
    restrictions: restrictionsOf(e) ?? inherited,
    manifestations: units.map((u) => u.name),
    conditional: e.hidden || parentHidden,
  };
}

/**
 * Turn an enhancement-style group into a table of sub-groups. A group either lists options directly
 * or nests further groups (e.g. Heroic Traits -> Aspects of Azyr -> Staunch Defender).
 */
function toTable(ctx: ExtractContext, fileId: string, group: Entryish): OptionTable {
  const table: OptionTable = { name: group.name, groups: [] };
  const visit = (g: Entryish, label: string, inherited?: string, parentHidden = false) => {
    const restriction = restrictionsOf(g) ?? inherited;
    // Hidden-by-default groups are only shown under conditions (e.g. seasonal "Scourge" tables).
    const hidden = parentHidden || g.hidden;
    const options: Option[] = [];
    for (const child of ctx.ds.children(fileId, g)) {
      if (child.kind === 'selectionEntryGroup') {
        // Flattened links re-export their children under the parent label.
        const flatten = (child as { flatten?: boolean }).flatten || child.link?.flatten;
        visit(child, flatten ? label : child.name, restriction, hidden);
      } else {
        const opt = toOption(ctx, fileId, child, restriction, hidden);
        if (opt.abilities.length) options.push(opt);
      }
    }
    if (options.length) {
      const existing = table.groups.find((x) => x.name === label);
      if (existing) existing.options.push(...options);
      else table.groups.push({ name: label, options });
    }
  };
  visit(group, group.name);
  return table;
}

/**
 * Catalogues whose root entries are imported into the army (`importRootEntries="true"`), e.g.
 * "Ironjawz - Big Waaagh!" imports "þ Big Waaagh!". Path to Glory and the universal Lores catalogue
 * are imported by every faction and are not part of the army's own content.
 */
const NOT_ARMY_CONTENT = /Path to Glory|^\W*Lores$/i;

function armySources(ctx: ExtractContext, cat: Catalogue): Catalogue[] {
  const out: Catalogue[] = [];
  const visit = (c: Catalogue) => {
    if (out.includes(c)) return;
    out.push(c);
    for (const link of c.catalogueLinks) {
      if (!link.importRootEntries) continue;
      const target = ctx.ds.catalogue(link.targetId);
      if (target && !NOT_ARMY_CONTENT.test(target.name)) visit(target);
    }
  };
  visit(cat);
  return out;
}

/** Root-level entries of the army's catalogues (inline + shared + links), resolved. */
function rootEntries(ctx: ExtractContext, cat: Catalogue, sources: Catalogue[]): ResolvedEntry[] {
  const out: ResolvedEntry[] = [];
  for (const src of sources) {
    for (const e of src.selectionEntries) out.push({ ...e, kind: 'selectionEntry' });
    for (const e of src.sharedSelectionEntries) out.push({ ...e, kind: 'selectionEntry' });
    for (const l of src.entryLinks) {
      const r = ctx.ds.resolveEntryLink(cat.id, l);
      if (r) out.push(r);
      else ctx.warnings.push(`${src.name}: unresolved entry link "${l.name}" -> ${l.targetId}`);
    }
  }
  return out;
}

function grandAllianceOf(units: Unit[]): GrandAlliance | undefined {
  const counts: Record<GrandAlliance, number> = { Order: 0, Chaos: 0, Death: 0, Destruction: 0 };
  for (const u of units) {
    for (const ga of Object.keys(counts) as GrandAlliance[]) {
      if (u.keywords.includes(ga.toUpperCase())) counts[ga]++;
    }
  }
  const best = (Object.entries(counts) as [GrandAlliance, number][]).sort((a, b) => b[1] - a[1])[0];
  return best && best[1] > 0 ? best[0] : undefined;
}

function assignSlugs(units: Unit[]): void {
  const used = new Set<string>();
  for (const u of units) {
    let slug = slugify(u.name);
    if (used.has(slug)) slug = `${slug}-${slugify(u.id).slice(0, 4)}`;
    used.add(slug);
    u.slug = slug;
  }
}

export function extractArmy(ctx: ExtractContext, cat: Catalogue, parentSlug?: string): Army {
  const { ds } = ctx;
  const sources = armySources(ctx, cat);
  const roots = rootEntries(ctx, cat, sources);
  const units: Unit[] = [];
  const unitIds = new Set<string>();
  const addUnit = (e: ResolvedEntry) => {
    if (unitIds.has(e.id)) return;
    unitIds.add(e.id);
    units.push(extractUnit(ds, cat.id, e));
  };

  const regiments = new RegimentOptionResolver(ds, cat, sources);
  for (const e of roots) {
    if (e.kind !== 'selectionEntry' || (e as SelectionEntry).type !== 'unit') continue;
    if (unitIds.has(e.id)) continue;
    addUnit(e);
    const unit = units[units.length - 1]!;
    if (unit.keywords.includes('HERO')) unit.regimentOptions = regiments.optionsFor(e);
  }

  const battleTraits: Ability[] = [];
  const traitIds = new Set<string>();
  for (const e of roots.filter((r) => /^Battle Traits/i.test(r.name))) {
    for (const a of collectDeep(ctx, cat.id, e).abilities) {
      if (traitIds.has(a.id)) continue;
      traitIds.add(a.id);
      battleTraits.push(a);
    }
  }

  const groups: ResolvedEntry[] = sources.flatMap((src) =>
    src.sharedSelectionEntryGroups.map((g) => ({ ...g, kind: 'selectionEntryGroup' as const })),
  );

  const formations: Option[] = [];
  for (const g of groups.filter((x) => /^Battle Formations/i.test(x.name))) {
    for (const child of ds.children(cat.id, g)) formations.push(toOption(ctx, cat.id, child));
  }

  const lores = { spellLores: [], prayerLores: [], manifestationLores: [] } as Record<
    keyof typeof LORE_KIND,
    Option[]
  >;
  for (const [key, re] of Object.entries(LORE_KIND) as [keyof typeof LORE_KIND, RegExp][]) {
    for (const g of groups.filter((x) => re.test(x.name))) {
      for (const lore of ds.children(cat.id, g)) {
        const opt = toOption(ctx, cat.id, lore);
        lores[key].push(opt);
        for (const u of collectDeep(ctx, cat.id, lore).units) addUnit(u);
      }
    }
  }

  const enhancements = groups
    .filter((g) => !g.hidden && !SKIP_GROUPS.some((re) => re.test(g.name)))
    .map((g) => toTable(ctx, cat.id, g))
    .filter((t) => t.groups.length > 0);

  assignSlugs(units);
  const name = cleanName(cat.name);
  const legends = /\[LEGENDS\]/i.test(cat.name);
  const isAor = parentSlug !== undefined;

  for (const u of units) {
    if (!u.stats.health && u.role !== 'FACTION TERRAIN')
      ctx.warnings.push(`${name}: unit "${u.name}" has no stats profile`);
  }

  return {
    id: cat.id,
    slug: slugify(name),
    name,
    parent: parentSlug,
    kind: isAor ? 'armyOfRenown' : 'faction',
    grandAlliance: grandAllianceOf(units),
    legends,
    revision: cat.revision,
    battleTraits,
    formations,
    enhancements,
    ...lores,
    units,
  };
}
