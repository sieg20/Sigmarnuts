/**
 * Regiment options for display ("0-1 Gryph-hounds, Any WARRIOR CHAMBER").
 *
 * Upstream encoding (see docs/DATA.md "Regiment options"):
 * - A hero's entry (link + target) has a modifier group conditioned on `self instanceOf
 *   <Regimental Leader>`. Inside it, modifiers like
 *     <modifier affects="self.entries.recursive.<X>" field="category" scope="force"
 *               type="add" value="<Regimental Option | Regimental Hero>"/>
 *   tag everything matching X (a category id or a unit's entry-link id) in the regiment.
 * - The limit comes from X's own `scope="force"` max constraint: its base value, or the value a
 *   modifier sets when conditions mention this leader (its link id or entry id). -1 = any.
 */
import type {
  Catalogue,
  Condition,
  ConditionGroup,
  Constraint,
  Dataset,
  EntryLink,
  Modifier,
  ModifierGroup,
  ResolvedEntry,
} from '@aos/bsdata';
import type { RegimentOption } from '../schema.ts';

function conditionIds(
  m: Pick<ModifierGroup, 'conditions' | 'conditionGroups' | 'localConditionGroups'>,
): Set<string> {
  const ids = new Set<string>();
  const cs = (list: Condition[]) => list.forEach((c) => c.childId && ids.add(c.childId));
  const gs = (list: ConditionGroup[]) =>
    list.forEach((g) => {
      cs(g.conditions);
      gs(g.conditionGroups);
      g.localConditionGroups.forEach((l) => cs(l.conditions));
    });
  cs(m.conditions);
  gs(m.conditionGroups);
  m.localConditionGroups.forEach((l) => cs(l.conditions));
  return ids;
}

/** All modifiers in a tree, each paired with the condition ids that gate it (own + ancestors'). */
function flattenModifiers(
  mods: Modifier[],
  groups: ModifierGroup[],
  inherited = new Set<string>(),
): { mod: Modifier; gate: Set<string> }[] {
  const out: { mod: Modifier; gate: Set<string> }[] = [];
  for (const mod of mods) out.push({ mod, gate: new Set([...inherited, ...conditionIds(mod)]) });
  for (const g of groups) {
    const gate = new Set([...inherited, ...conditionIds(g)]);
    out.push(...flattenModifiers(g.modifiers, g.modifierGroups, gate));
  }
  return out;
}

interface Target {
  name: string;
  kind: RegimentOption['kind'];
  constraints: Constraint[];
  modifiers: Modifier[];
  modifierGroups: ModifierGroup[];
}

export class RegimentOptionResolver {
  private readonly leaderId: string | undefined;
  private readonly optionId: string | undefined;
  private readonly heroId: string | undefined;
  private readonly linksById = new Map<string, EntryLink>();

  constructor(
    private readonly ds: Dataset,
    private readonly cat: Catalogue,
    sources: Catalogue[],
  ) {
    const cats = ds.gameSystem.categoryEntries;
    this.leaderId = cats.find((c) => c.name === 'Regimental Leader')?.id;
    this.optionId = cats.find((c) => c.name === 'Regimental Option')?.id;
    this.heroId = cats.find((c) => c.name === 'Regimental Hero')?.id;
    for (const src of sources) for (const l of src.entryLinks) this.linksById.set(l.id, l);
  }

  private target(id: string): Target | undefined {
    const link = this.linksById.get(id);
    if (link) {
      const resolved = this.ds.resolveEntryLink(this.cat.id, link);
      return {
        name: resolved?.name ?? link.name,
        kind: 'unit',
        constraints: link.constraints,
        modifiers: link.modifiers,
        modifierGroups: link.modifierGroups,
      };
    }
    const hit = this.ds.lookup(this.cat.id, id);
    if (!hit) return undefined;
    if ('constraints' in hit && !('targetId' in hit) && !('typeName' in hit)) {
      const isCategory = !('selectionEntries' in hit);
      return {
        name: hit.name,
        kind: isCategory ? 'keyword' : 'unit',
        constraints: hit.constraints,
        modifiers: hit.modifiers,
        modifierGroups: hit.modifierGroups,
      };
    }
    return undefined;
  }

  private limit(t: Target, leaderIds: Set<string>): number | undefined {
    const c = t.constraints.find((x) => x.type === 'max' && x.scope === 'force');
    if (!c) return undefined;
    for (const { mod, gate } of flattenModifiers(t.modifiers, t.modifierGroups)) {
      if (mod.field !== c.id || mod.type !== 'set') continue;
      if ([...leaderIds].some((id) => gate.has(id))) {
        const v = Number(mod.value);
        return v < 0 ? undefined : v;
      }
    }
    return c.value < 0 ? undefined : c.value;
  }

  /** Options for a root-level unit entry (reached through its faction entry link). */
  optionsFor(entry: ResolvedEntry): RegimentOption[] {
    if (!this.leaderId || !this.optionId) return [];
    const leaderIds = new Set([entry.id, ...(entry.link ? [entry.link.id] : [])]);
    const out: RegimentOption[] = [];
    const seen = new Set<string>();
    for (const { mod, gate } of flattenModifiers(entry.modifiers, entry.modifierGroups)) {
      if (mod.field !== 'category' || mod.type !== 'add') continue;
      if (mod.value !== this.optionId && mod.value !== this.heroId) continue;
      if (!gate.has(this.leaderId)) continue;
      const m = /^self\.entries\.recursive\.(.+)$/.exec(mod.affects ?? '');
      if (!m || seen.has(m[1]!)) continue;
      seen.add(m[1]!);
      const t = this.target(m[1]!);
      if (!t) continue;
      out.push({
        name: t.name,
        kind: t.kind,
        slot: mod.value === this.heroId ? 'hero' : 'option',
        max: this.limit(t, leaderIds),
      });
    }
    return out;
  }
}
