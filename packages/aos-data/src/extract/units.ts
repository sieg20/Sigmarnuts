import type { Dataset, Profile, ResolvedEntry, SelectionEntry } from '@aos/bsdata';
import type { Ability, ModelGroup, Unit, Weapon } from '../schema.ts';
import { splitUnitName } from '../text.ts';
import { isAbilityProfile, toAbility } from './abilities.ts';

/** Builder categories that are not rules keywords even though some are upper-case. */
const NON_KEYWORD_CATEGORIES = new Set(['Configuration', 'Reference', 'Army Composition']);

export function isKeyword(name: string): boolean {
  return name === name.toUpperCase() && /[A-Z]/.test(name) && !NON_KEYWORD_CATEGORIES.has(name);
}

function points(e: { costs: { typeId: string; value: number }[] }): number | undefined {
  return e.costs.find((c) => c.typeId === 'points')?.value;
}

function minMax(e: SelectionEntry | ResolvedEntry): { min: number; max: number } {
  let min = 0;
  let max = Infinity;
  for (const c of e.constraints) {
    if (c.field !== 'selections' || c.scope !== 'parent') continue;
    if (c.type === 'min') min = c.value;
    if (c.type === 'max' && c.value >= 0) max = c.value;
  }
  return { min, max: Number.isFinite(max) ? max : min };
}

function toWeapon(p: Profile, models: string[], optional: boolean): Weapon {
  const ch = new Map(p.characteristics.map((c) => [c.name, c.value]));
  const abilities = (ch.get('Ability') ?? '')
    .replace(/\*\*|\^\^/g, '') // names only; drop bold/keyword markup
    .split(/,\s*(?![^()]*\))/)
    .map((s) => s.trim())
    .filter((s) => s && s !== '-');
  return {
    name: p.name,
    type: p.typeName === 'Ranged Weapon' ? 'ranged' : 'melee',
    range: ch.get('Rng') || undefined,
    attacks: ch.get('Atk') ?? '',
    hit: ch.get('Hit') ?? '',
    wound: ch.get('Wnd') ?? '',
    rend: ch.get('Rnd') ?? '',
    damage: ch.get('Dmg') ?? '',
    abilities,
    models,
    optional,
  };
}

interface WalkState {
  model?: string;
  optional: boolean;
}

/**
 * Extract a display warscroll from a resolved unit entry.
 * `fileId` is the catalogue the unit was reached from (used for id lookups).
 */
export function extractUnit(ds: Dataset, fileId: string, entry: ResolvedEntry): Unit {
  const categories = entry.categoryLinks.map((l) => ({
    name: ds.categoryName(fileId, l.targetId) ?? l.name,
    primary: l.primary,
  }));
  const keywords = [...new Set(categories.map((c) => c.name).filter(isKeyword))];
  const tags = [...new Set(categories.map((c) => c.name).filter((n) => !isKeyword(n)))];

  let statsProfile: Profile | undefined;
  const abilities: Ability[] = [];
  const abilityIds = new Set<string>();
  const weapons = new Map<string, Weapon>();
  const models: ModelGroup[] = [];

  const addAbility = (p: Profile) => {
    if (abilityIds.has(p.id)) return;
    abilityIds.add(p.id);
    abilities.push(toAbility(p));
  };

  const takeProfiles = (profiles: Profile[], state: WalkState) => {
    for (const p of profiles) {
      if (p.typeName === 'Unit' || p.typeName === 'Manifestation') statsProfile ??= p;
      else if (p.typeName === 'Melee Weapon' || p.typeName === 'Ranged Weapon') {
        const existing = weapons.get(p.name);
        const model = state.model ?? entry.name;
        if (existing) {
          if (!existing.models.includes(model)) existing.models.push(model);
          existing.optional &&= state.optional;
        } else weapons.set(p.name, toWeapon(p, [model], state.optional));
      } else if (isAbilityProfile(p)) addAbility(p);
    }
  };

  const takeInfoLinks = (e: { infoLinks: ResolvedEntry['infoLinks'] }) => {
    for (const il of e.infoLinks) {
      const target = ds.resolveInfoLink(fileId, il);
      if (target && 'typeName' in target && isAbilityProfile(target)) addAbility(target);
    }
  };

  const walk = (e: SelectionEntry | ResolvedEntry, state: WalkState, depth: number) => {
    takeProfiles(e.profiles, state);
    takeInfoLinks(e);
    for (const child of e.selectionEntries) {
      const { min, max } = minMax(child);
      if (child.type === 'model') {
        const baseSize = child.rules.find((r) => r.name === 'Base Size')?.description;
        models.push({ name: child.name, min, max, baseSize: baseSize || undefined });
        walk(child, { model: child.name, optional: false }, depth + 1);
      } else {
        walk(child, { ...state, optional: state.optional || min === 0 }, depth + 1);
      }
    }
    for (const g of e.selectionEntryGroups) {
      if (g.hidden && depth === 0) continue; // e.g. Path to Glory "Battle Wounds + Scars"
      walk(g as unknown as SelectionEntry, { ...state, optional: true }, depth + 1);
    }
    // Entry links inside a unit point at shared weapons/options; skip roster-level links
    // (General, Battle Wounds + Scars...) which carry no warscroll content.
    for (const l of e.entryLinks) {
      const r = ds.resolveEntryLink(fileId, l);
      if (!r || r.kind !== 'selectionEntry') continue;
      if ((r as SelectionEntry).type === 'model') {
        const { min, max } = minMax(l as unknown as SelectionEntry);
        const baseSize = r.rules.find((x) => x.name === 'Base Size')?.description;
        models.push({ name: r.name, min, max, baseSize: baseSize || undefined });
        walk(r, { model: r.name, optional: false }, depth + 1);
      } else if (r.profiles.some((p) => p.typeName.endsWith('Weapon'))) {
        walk(r, { ...state, optional: state.optional || minMax(l as never).min === 0 }, depth + 1);
      }
    }
  };
  walk(entry, { optional: false }, 0);

  const stat = new Map(statsProfile?.characteristics.map((c) => [c.name, c.value]) ?? []);
  const primary = categories.find((c) => c.primary)?.name;
  const isManifestation = statsProfile?.typeName === 'Manifestation';
  const level = (re: RegExp) => {
    for (const k of keywords) {
      const m = re.exec(k);
      if (m) return Number(m[1]);
    }
    return undefined;
  };
  const ward = keywords.map((k) => /^WARD \((\d\+)\)$/.exec(k)?.[1]).find(Boolean);

  const { title, subtitle } = splitUnitName(entry.name);
  return {
    id: entry.id,
    slug: '', // assigned by the army extractor (needs sibling names to de-duplicate)
    name: entry.name,
    title,
    subtitle,
    points: points(entry),
    role: isManifestation ? 'MANIFESTATION' : (primary ?? keywords[0] ?? 'UNIT'),
    keywords,
    tags,
    legends: tags.includes('Legends'),
    unique: keywords.includes('UNIQUE'),
    ward,
    wizard: level(/^WIZARD \((\d+)\)$/),
    priest: level(/^PRIEST \((\d+)\)$/),
    stats: {
      move: stat.get('Move') || undefined,
      health: stat.get('Health') || undefined,
      save: stat.get('Save') || undefined,
      control: stat.get('Control') || undefined,
      banishment: stat.get('Banishment') || undefined,
    },
    weapons: [...weapons.values()],
    abilities,
    models,
    unitSize: models.reduce((n, m) => n + (m.min || m.max), 0) || 1,
    publication: entry.publicationId
      ? ds.gameSystem.publications.find((p) => p.id === entry.publicationId)?.name
      : undefined,
    notes: entry.rules
      .filter((r) => r.name !== 'Base Size' && r.description)
      .map((r) => ({ name: r.name, text: r.description })),
    conditional: entry.hidden,
    regimentOptions: [], // filled in by the army extractor for root-level heroes
  };
}
