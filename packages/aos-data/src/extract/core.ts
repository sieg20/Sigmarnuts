/**
 * Content that isn't tied to one army: battle packs, keyword abilities (Ward, Fly...), the weapon
 * ability / terrain glossary, battle tactic cards, universal manifestation lores and
 * Regiments of Renown.
 */
import { coreAbilities } from '../core-abilities.ts';
import type {
  Condition,
  ConditionGroup,
  Modifier,
  ModifierGroup,
  ResolvedEntry,
  SelectionEntry,
} from '@aos/bsdata';
import type {
  Ability,
  Army,
  BattlePack,
  BattleTacticCard,
  Core,
  GlossaryRule,
  KeywordAbility,
  Option,
  RegimentOfRenown,
  Unit,
} from '../schema.ts';
import { cleanName, slugify } from '../text.ts';
import { isAbilityProfile, toAbility } from './abilities.ts';
import { collectDeep, toOption, type ExtractContext } from './armies.ts';
import { extractUnit } from './units.ts';

const COST_GHB = 'de92-2099-fbf7-a156';
const COST_PTG = 'e63c-79ff-93ba-c5eb';
const WEAPON_RULE = /^(Crit|Anti-|Charge|Companion|Shoot In Combat)/i;
const TERRAIN_RULE = /^(Cover|Impassable|Obscuring|Place of Power|Unstable)/i;

/** Every condition childId inside modifiers / modifier groups / condition groups. */
function conditionChildIds(mods: (Modifier | ModifierGroup)[]): Set<string> {
  const ids = new Set<string>();
  const fromConditions = (cs: Condition[]) => cs.forEach((c) => c.childId && ids.add(c.childId));
  const fromGroups = (gs: ConditionGroup[]) =>
    gs.forEach((g) => {
      fromConditions(g.conditions);
      fromGroups(g.conditionGroups);
      g.localConditionGroups.forEach((l) => fromConditions(l.conditions));
    });
  const visit = (m: Modifier | ModifierGroup) => {
    fromConditions(m.conditions);
    fromGroups(m.conditionGroups);
    m.localConditionGroups.forEach((l) => fromConditions(l.conditions));
    if ('modifierGroups' in m) {
      m.modifiers.forEach(visit);
      m.modifierGroups.forEach(visit);
    }
  };
  mods.forEach(visit);
  return ids;
}

function battlePacks(ctx: ExtractContext): BattlePack[] {
  const out: BattlePack[] = [];
  for (const f of ctx.ds.gameSystem.forceEntries) {
    const ghb = f.costs.some((c) => c.typeId === COST_GHB && c.value > 0);
    const ptg = f.costs.some((c) => c.typeId === COST_PTG && c.value > 0);
    if (!ghb && !ptg) continue;
    const name = cleanName(f.name);
    out.push({ id: f.id, slug: slugify(name), name, kind: ghb ? 'matched' : 'pathToGlory' });
  }
  return out;
}

function keywordAbilities(ctx: ExtractContext): KeywordAbility[] {
  const gs = ctx.ds.gameSystem;
  const byProfile = new Map<string, KeywordAbility>();
  for (const cat of gs.categoryEntries) {
    for (const il of cat.infoLinks) {
      const p = ctx.ds.resolveInfoLink(gs.id, il);
      if (!p || !('typeName' in p) || !isAbilityProfile(p)) continue;
      const entry = byProfile.get(p.id) ?? { keywords: [], ability: toAbility(p) };
      entry.keywords.push(cat.name);
      byProfile.set(p.id, entry);
    }
  }
  // Shared profiles not linked from a keyword (e.g. "Beast", "Activate Place of Power").
  for (const p of gs.sharedProfiles) {
    if (isAbilityProfile(p) && !byProfile.has(p.id)) {
      byProfile.set(p.id, { keywords: [], ability: toAbility(p) });
    }
  }
  return [...byProfile.values()];
}

function glossary(ctx: ExtractContext): GlossaryRule[] {
  const seen = new Set<string>();
  const out: GlossaryRule[] = [];
  const rules = [...ctx.ds.gameSystem.sharedRules].sort(
    (a, b) => Number(a.hidden) - Number(b.hidden),
  );
  for (const r of rules) {
    if (seen.has(r.name) || !r.description) continue;
    seen.add(r.name);
    out.push({
      id: r.id,
      name: r.name,
      category: WEAPON_RULE.test(r.name)
        ? 'weapon'
        : TERRAIN_RULE.test(r.name)
          ? 'terrain'
          : 'other',
      text: r.description,
    });
  }
  return out;
}

function battleTacticCards(ctx: ExtractContext, packs: BattlePack[]): BattleTacticCard[] {
  const gs = ctx.ds.gameSystem;
  const packById = new Map(packs.map((p) => [p.id, p.slug]));
  const packsFor = (mods: (Modifier | ModifierGroup)[]) =>
    [...conditionChildIds(mods)].map((id) => packById.get(id)).filter((s): s is string => !!s);

  const cards = new Map<string, BattleTacticCard>();
  for (const root of gs.selectionEntries.filter((e) => /^Battle Tactic Cards$/i.test(e.name))) {
    const rootPacks = packsFor([...root.modifiers, ...root.modifierGroups]);
    for (const group of root.selectionEntryGroups) {
      const groupPacks = packsFor([...group.modifiers, ...group.modifierGroups]);
      const packSlugs = groupPacks.length ? groupPacks : rootPacks;
      for (const e of group.selectionEntries) {
        const p = e.profiles.find((x) => x.typeName === 'Battle Tactic Card');
        if (!p) continue;
        const existing = cards.get(p.name);
        if (existing) {
          for (const s of packSlugs)
            if (!existing.battlePacks.includes(s)) existing.battlePacks.push(s);
          if (!existing.entryIds.includes(e.id)) existing.entryIds.push(e.id);
          continue;
        }
        const tiers = p.characteristics
          .filter((c) => c.name !== 'Card' && c.value)
          .map((c) => {
            const colon = c.value.indexOf(':');
            return colon > 0
              ? {
                  tier: c.name,
                  title: c.value.slice(0, colon).trim(),
                  text: c.value.slice(colon + 1).trim(),
                }
              : { tier: c.name, title: '', text: c.value };
          });
        cards.set(p.name, {
          id: p.id,
          entryIds: [e.id],
          name: p.name,
          tiers,
          battlePacks: [...packSlugs],
        });
      }
    }
  }
  return [...cards.values()];
}

function universalManifestations(ctx: ExtractContext): { lores: Option[]; units: Unit[] } {
  const lores: Option[] = [];
  const units: Unit[] = [];
  const cat = ctx.ds.catalogues.find((c) => /^\W*Lores$/.test(c.name));
  if (!cat) {
    ctx.warnings.push('Lores catalogue not found');
    return { lores, units };
  }
  const seenUnits = new Set<string>();
  for (const g of cat.sharedSelectionEntryGroups.filter((x) => x.name === 'Manifestation Lores')) {
    const group: ResolvedEntry = { ...g, kind: 'selectionEntryGroup' };
    for (const lore of ctx.ds.children(cat.id, group)) {
      lores.push(toOption(ctx, cat.id, lore));
      for (const u of collectDeep(ctx, cat.id, lore).units) {
        if (seenUnits.has(u.id)) continue;
        seenUnits.add(u.id);
        const unit = extractUnit(ctx.ds, cat.id, u);
        unit.slug = slugify(unit.name);
        units.push(unit);
      }
    }
  }
  return { lores, units };
}

/**
 * Regiments of Renown: one force entry per RoR in the game system (name, points), an
 * "Regiment of Renown: <name>" entry in the RoR catalogue (abilities), and root entry links in the
 * RoR catalogue whose modifier groups set their min constraint when that force is selected (units).
 */
function regimentsOfRenown(
  ctx: ExtractContext,
  armies: Army[],
): { regiments: RegimentOfRenown[]; units: Unit[] } {
  const extraUnits = new Map<string, Unit>();
  const rorCat = ctx.ds.catalogues.find((c) => /Regiments of Renown/.test(c.name));
  if (!rorCat) {
    ctx.warnings.push('Regiments of Renown catalogue not found');
    return { regiments: [], units: [] };
  }

  const unitArmy = new Map<string, string>();
  for (const a of [...armies].sort(
    (x, y) => Number(x.kind !== 'faction') - Number(y.kind !== 'faction'),
  )) {
    for (const u of a.units) if (!unitArmy.has(u.id)) unitArmy.set(u.id, a.slug);
  }

  const abilityEntries = rorCat.sharedSelectionEntries.filter((e) =>
    /^Regiment of Renown:/i.test(e.name),
  );
  const out: RegimentOfRenown[] = [];
  for (const force of ctx.ds.gameSystem.forceEntries) {
    // Most regiments have a "Regiment of Renown: X" entry with their abilities. Single-unit ones
    // (Mask of the Deceiver, Rogue Engine...) have none: their rules are on the warscroll.
    const abilityEntry = abilityEntries.find((e) =>
      conditionChildIds([...e.modifiers, ...e.modifierGroups]).has(force.id),
    );

    const abilities: Ability[] = [];
    for (const p of abilityEntry?.profiles ?? [])
      if (isAbilityProfile(p)) abilities.push(toAbility(p));

    const units: RegimentOfRenown['units'] = [];
    for (const link of rorCat.entryLinks) {
      const minIds = new Set(link.constraints.filter((c) => c.type === 'min').map((c) => c.id));
      for (const g of link.modifierGroups) {
        if (!conditionChildIds([g]).has(force.id)) continue;
        const setMin = g.modifiers.find((m) => m.type === 'set' && minIds.has(m.field));
        const count = setMin ? Number(setMin.value) : 1;
        if (!count) continue;
        const target = ctx.ds.lookup(rorCat.id, link.targetId) as SelectionEntry | undefined;
        const army = unitArmy.get(link.targetId);
        if (!army && !extraUnits.has(link.targetId)) {
          const resolved = ctx.ds.resolveEntryLink(rorCat.id, link);
          if (resolved && (resolved as SelectionEntry).type === 'unit') {
            extraUnits.set(link.targetId, extractUnit(ctx.ds, rorCat.id, resolved));
          }
        }
        units.push({ id: link.targetId, name: target?.name ?? link.name, count, army });
      }
    }
    if (!abilityEntry && !units.length) continue; // not a Regiment of Renown
    if (!units.length) ctx.warnings.push(`Regiment of Renown "${force.name}": no units found`);

    const name = cleanName(force.name);
    out.push({
      id: force.id,
      slug: slugify(name),
      name,
      points: force.costs.find((c) => c.typeId === 'points')?.value,
      abilities,
      units,
      legends: /\[LEGENDS\]/i.test(force.name),
    });
  }

  const units = [...extraUnits.values()];
  const used = new Set<string>();
  for (const u of units) {
    let slug = slugify(u.name);
    if (used.has(slug)) slug = `${slug}-${slugify(u.id).slice(0, 4)}`;
    used.add(slug);
    u.slug = slug;
  }
  return { regiments: out, units };
}

export function extractCore(ctx: ExtractContext, armies: Army[]): Core {
  const packs = battlePacks(ctx);
  const { lores, units: manifestations } = universalManifestations(ctx);
  const { regiments, units } = regimentsOfRenown(ctx, armies);
  return {
    battlePacks: packs,
    coreAbilities: coreAbilities(),
    keywordAbilities: keywordAbilities(ctx),
    rules: glossary(ctx),
    battleTacticCards: battleTacticCards(ctx, packs),
    manifestationLores: lores,
    manifestations,
    regimentsOfRenown: regiments,
    units,
  };
}
