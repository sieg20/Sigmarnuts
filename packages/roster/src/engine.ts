/**
 * Evaluates a roster against BattleScribe data: applies modifiers (hidden, categories, costs,
 * constraint values, messages) under their conditions, then checks constraints.
 *
 * Modifiers can depend on categories that other modifiers add (a hero becomes the Regimental
 * Leader, which then adds "Regimental Option" to units in its force), so states are computed in
 * passes until nothing changes. Within a pass, a node's own conditions see its in-progress state
 * and other nodes' latest states. That makes "the first hero in a regiment is its leader" stable.
 */
import type {
  CategoryEntry,
  Condition,
  ConditionGroup,
  Constraint,
  ForceEntry,
  ForceEntryLink,
  LocalConditionGroup,
  Modifier,
  ModifierGroup,
  Repeat,
} from '@aos/bsdata';
import type { Catalog, DefNode } from './catalog.ts';
import type { Force, Roster, Selection } from './model.ts';

// ---------------------------------------------------------------------------------------------
// Node tree

export interface NodeState {
  hidden: boolean;
  name: string;
  categories: Set<string>;
  primary: string | undefined;
  /** Cost per single instance, by cost type id. */
  costs: Map<string, number>;
  /** Effective constraint values by constraint id. */
  limits: Map<string, number>;
  messages: { level: 'error' | 'warning' | 'info'; text: string }[];
}

interface BaseNode {
  id: string;
  state: NodeState;
}

export interface RosterNode extends BaseNode {
  kind: 'roster';
  data: Roster;
  forces: ForceNode[];
  parent: undefined;
}

export interface ForceNode extends BaseNode {
  kind: 'force';
  data: Force;
  def: ForceEntry;
  link?: ForceEntryLink;
  catalogueId: string;
  parent: RosterNode | ForceNode;
  forces: ForceNode[];
  selections: SelNode[];
}

export interface SelNode extends BaseNode {
  kind: 'selection';
  data: Selection;
  def: DefNode;
  ids: Set<string>;
  parent: ForceNode | SelNode;
  force: ForceNode;
  selections: SelNode[];
  /** Hidden by a group on its definition path. */
  groupHidden: boolean;
}

export type Node = RosterNode | ForceNode | SelNode;
type Container = ForceNode | SelNode;

export interface BuildProblem {
  nodeId: string;
  text: string;
}

function emptyState(name: string): NodeState {
  return {
    hidden: false,
    name,
    categories: new Set(),
    primary: undefined,
    costs: new Map(),
    limits: new Map(),
    messages: [],
  };
}

function cloneState(s: NodeState): NodeState {
  return {
    hidden: s.hidden,
    name: s.name,
    categories: new Set(s.categories),
    primary: s.primary,
    costs: new Map(s.costs),
    limits: new Map(s.limits),
    messages: [...s.messages],
  };
}

function sameState(a: NodeState, b: NodeState): boolean {
  if (a.hidden !== b.hidden || a.name !== b.name || a.primary !== b.primary) return false;
  if (a.categories.size !== b.categories.size) return false;
  for (const c of a.categories) if (!b.categories.has(c)) return false;
  for (const [k, v] of a.costs) if (b.costs.get(k) !== v) return false;
  for (const [k, v] of a.limits) if (b.limits.get(k) !== v) return false;
  if (a.messages.length !== b.messages.length) return false;
  return true;
}

function baseSelState(def: DefNode): NodeState {
  const s = emptyState(def.entry.name);
  s.hidden = def.entry.hidden;
  for (const c of def.entry.categoryLinks) {
    s.categories.add(c.targetId);
    if (c.primary) s.primary = c.targetId;
  }
  for (const c of def.entry.costs) s.costs.set(c.typeId, c.value);
  for (const k of def.entry.constraints) s.limits.set(k.id, k.value);
  return s;
}

function forceConstraints(f: ForceNode): Constraint[] {
  return [...f.def.constraints, ...(f.link?.constraints ?? [])];
}

function baseForceState(def: ForceEntry, link?: ForceEntryLink): NodeState {
  const s = emptyState(def.name);
  s.hidden = def.hidden || (link?.hidden ?? false);
  for (const c of def.categoryLinks) {
    s.categories.add(c.targetId);
    for (const k of c.constraints) s.limits.set(k.id, k.value);
  }
  for (const c of def.costs) s.costs.set(c.typeId, c.value);
  for (const k of [...def.constraints, ...(link?.constraints ?? [])]) s.limits.set(k.id, k.value);
  return s;
}

// ---------------------------------------------------------------------------------------------
// Tree traversal helpers

function* selectionsUnder(c: Container, deep: boolean): Generator<SelNode> {
  for (const s of c.selections) {
    yield s;
    if (deep) yield* selectionsUnder(s, true);
  }
}

function* forcesUnder(n: RosterNode | ForceNode): Generator<ForceNode> {
  for (const f of n.forces) {
    yield f;
    yield* forcesUnder(f);
  }
}

function forceOf(n: Node): ForceNode | undefined {
  if (n.kind === 'force') return n;
  if (n.kind === 'selection') return n.force;
  return undefined;
}

function rootEntryOf(n: Node): SelNode | undefined {
  if (n.kind !== 'selection') return undefined;
  let cur: SelNode = n;
  while (cur.parent.kind === 'selection') cur = cur.parent;
  return cur;
}

function rosterOf(n: Node): RosterNode {
  let cur: Node = n;
  while (cur.parent) cur = cur.parent;
  return cur as RosterNode;
}

function ancestors(n: Node): Node[] {
  const out: Node[] = [];
  let cur = n.parent;
  while (cur) {
    out.push(cur);
    cur = cur.parent;
  }
  return out;
}

function isAncestorOrSelf(a: Node, n: Node): boolean {
  let cur: Node | undefined = n;
  while (cur) {
    if (cur === a) return true;
    cur = cur.parent;
  }
  return false;
}

/** Number of instances a node stands for (selections can be bought in multiples). */
function count(n: Node): number {
  return n.kind === 'selection' ? n.data.number : 1;
}

// ---------------------------------------------------------------------------------------------
// The evaluator

/** A modifier reaching outside its own entry (`affects=self.entries...`, `scope=root-entry`). */
interface ExternalMod {
  mod: Modifier;
  times: number;
  /** The node whose subtree it applies to. */
  base: Node;
  /** Only nodes matching this id/category (undefined = all). */
  match?: string;
  /** Applies only to this node (scope=root-entry from a child). */
  only?: Node;
}

const NUMERIC_TYPES = new Set([
  'set',
  'increment',
  'decrement',
  'multiply',
  'divide',
  'ceil',
  'floor',
]);
const MESSAGE_FIELDS = new Set(['error', 'warning', 'info']);

export class Evaluator {
  readonly cat: Catalog;
  readonly root: RosterNode;
  readonly problems: BuildProblem[] = [];
  /** Every force and selection in document order. */
  readonly order: (ForceNode | SelNode)[] = [];
  readonly byId = new Map<string, ForceNode | SelNode>();
  private external: ExternalMod[] = [];
  readonly costTypeIds: Set<string>;

  constructor(cat: Catalog, roster: Roster) {
    this.cat = cat;
    this.costTypeIds = new Set(cat.ds.gameSystem.costTypes.map((c) => c.id));
    this.root = {
      kind: 'roster',
      id: roster.id,
      data: roster,
      forces: [],
      parent: undefined,
      state: emptyState(roster.name),
    };
    for (const f of roster.forces) this.buildForce(f, this.root, undefined);
    this.run();
  }

  // -- building ------------------------------------------------------------------------------

  private buildForce(f: Force, parent: RosterNode | ForceNode, parentDef: ForceEntry | undefined) {
    let def: ForceEntry | undefined;
    let link: ForceEntryLink | undefined;
    if (parentDef) {
      const child = this.cat.childForces(parentDef).find((c) => c.entry.id === f.entryId);
      def = child?.entry;
      link = child?.link;
    } else {
      def = this.cat.rootForces().find((x) => x.id === f.entryId);
    }
    def ??= this.cat.forceEntry(f.entryId);
    if (!def) {
      this.problems.push({ nodeId: f.id, text: `Unknown force entry ${f.entryId}` });
      return;
    }
    const node: ForceNode = {
      kind: 'force',
      id: f.id,
      data: f,
      def,
      link,
      catalogueId: f.catalogueId,
      parent,
      forces: [],
      selections: [],
      state: baseForceState(def, link),
    };
    parent.forces.push(node);
    this.order.push(node);
    this.byId.set(node.id, node);
    const roots = this.cat.roots(f.catalogueId);
    for (const s of f.selections) this.buildSelection(s, node, node, roots);
    for (const c of f.forces) this.buildForce(c, node, def);
  }

  private buildSelection(s: Selection, parent: Container, force: ForceNode, candidates: DefNode[]) {
    const def = this.cat.find(candidates, s.entryId);
    if (!def) {
      this.problems.push({
        nodeId: s.id,
        text: `A selection no longer exists in the data (entry ${s.entryId}); it was skipped.`,
      });
      return;
    }
    const node = this.makeSel(s, def, parent, force);
    parent.selections.push(node);
    this.order.push(node);
    this.byId.set(node.id, node);
    const kids = this.cat.children(def);
    for (const c of s.selections) this.buildSelection(c, node, force, kids);
  }

  private makeSel(s: Selection, def: DefNode, parent: Container, force: ForceNode): SelNode {
    return {
      kind: 'selection',
      id: s.id,
      data: s,
      def,
      ids: new Set(def.ids),
      parent,
      force,
      selections: [],
      state: baseSelState(def),
      groupHidden: false,
    };
  }

  // -- passes --------------------------------------------------------------------------------

  private run() {
    for (let pass = 0; pass < 6; pass++) {
      this.external = this.collectExternal();
      let changed = false;
      for (const n of this.order) {
        const next = n.kind === 'force' ? this.computeForce(n) : this.computeSel(n);
        if (!sameState(n.state, next)) changed = true;
        n.state = next;
      }
      if (!changed && pass > 0) break;
    }
  }

  /** Recompute a force's state from its definition. */
  computeForce(n: ForceNode): NodeState {
    n.state = baseForceState(n.def, n.link);
    this.applyAll(n.def.modifiers, n.def.modifierGroups, n, n.state, 1);
    if (n.link) this.applyAll(n.link.modifiers, n.link.modifierGroups, n, n.state, 1);
    for (const c of n.def.categoryLinks)
      this.applyAll(c.modifiers, c.modifierGroups, n, n.state, 1);
    return n.state;
  }

  /** Recompute a selection's state from its definition plus modifiers reaching it. */
  computeSel(n: SelNode): NodeState {
    // Modifiers from other selections first (e.g. a leader adding "Regimental Option"), so this
    // entry's own conditions ("hidden unless Regimental Option") see them. Some chain the other
    // way: Master Moulder's own modifier adds a category that Lord Skreech's modifier matches
    // on, and that one adds the category Master Moulder's "hidden unless" checks. So when the
    // entry's own modifiers add a category an outside modifier was waiting for, start again
    // with it.
    let gained = new Set<string>();
    for (let round = 0; round < 4; round++) {
      n.state = baseSelState(n.def);
      const waiting = new Set<string>();
      for (const ext of this.external) {
        if (ext.only ? ext.only !== n : !isAncestorOrSelf(ext.base, n)) continue;
        if (ext.match && !gained.has(ext.match) && !this.isInstance(n, ext.match)) {
          waiting.add(ext.match);
          continue;
        }
        this.applyMod(ext.mod, n.state, ext.times);
      }
      // Categories first (modifier groups included), so the entry's other modifiers see what it
      // is: "hidden unless Mob Wrangler" on a Murknob was evaluated before the group that adds
      // Mob Wrangler, and a Big Waaagh! hero's "equal numbers of regiments" error (which counts
      // Regimental Leaders, itself included) came before the modifier making it the leader.
      const { modifiers, modifierGroups } = n.def.entry;
      this.applyAll(modifiers, modifierGroups, n, n.state, 1, 'category');
      const now = [...waiting].filter((c) => n.state.categories.has(c));
      if (now.length && round < 3) {
        gained = new Set([...gained, ...now]);
        continue;
      }
      this.applyAll(modifiers, modifierGroups, n, n.state, 1, 'rest');
      break;
    }
    // A group's conditions are evaluated from the selection (or force) that owns the group,
    // e.g. "parent instanceOf <battle pack>" on a group under a root selection.
    n.groupHidden = n.def.groups.some((g) => this.groupState(g, n.parent).hidden);
    return n.state;
  }

  /** State of a group, evaluated with its owning selection/force as context. */
  groupState(g: DefNode, ctx: Node): NodeState {
    const s = emptyState(g.entry.name);
    s.hidden = g.entry.hidden;
    for (const k of g.entry.constraints) s.limits.set(k.id, k.value);
    this.applyAll(g.entry.modifiers, g.entry.modifierGroups, ctx, s, 1);
    return s;
  }

  /** Effective limits of a category's own constraints, evaluated in a force. */
  categoryLimits(c: CategoryEntry, f: ForceNode): Map<string, number> {
    const s = emptyState(c.name);
    for (const k of c.constraints) s.limits.set(k.id, k.value);
    this.applyAll(c.modifiers, c.modifierGroups, f, s, 1);
    return s.limits;
  }

  /**
   * State for an entry that isn't selected yet, as if it were added under `parent`.
   * Used for "can I add this?" and for min constraints on unselected entries.
   */
  candidate(def: DefNode, parent: Container): SelNode {
    const s: Selection = { id: '__candidate__', entryId: def.id, number: 1, selections: [] };
    const node = this.makeSel(s, def, parent, forceOf(parent)!);
    this.computeSel(node);
    return node;
  }

  /** A force that isn't in the roster yet, as if added under `parent`. */
  candidateForce(
    def: ForceEntry,
    link: ForceEntryLink | undefined,
    parent: RosterNode | ForceNode,
    catalogueId: string,
  ): ForceNode {
    const data: Force = {
      id: '__candidate__',
      entryId: def.id,
      catalogueId,
      selections: [],
      forces: [],
    };
    const node: ForceNode = {
      kind: 'force',
      id: data.id,
      data,
      def,
      link,
      catalogueId,
      parent,
      forces: [],
      selections: [],
      state: baseForceState(def, link),
    };
    this.computeForce(node);
    return node;
  }

  // -- modifiers -----------------------------------------------------------------------------

  /** Modifiers that act on other nodes, with conditions checked against their owner. */
  private collectExternal(): ExternalMod[] {
    const out: ExternalMod[] = [];
    for (const n of this.order) {
      if (n.kind !== 'selection') continue;
      const visit = (mods: Modifier[], groups: ModifierGroup[], times: number) => {
        for (const m of mods) {
          const isAffects = m.affects?.startsWith('self.entries');
          const isRootScoped =
            !m.affects && m.scope === 'root-entry' && n.parent.kind === 'selection';
          if (!isAffects && !isRootScoped) continue;
          if (!this.conditionsPass(m, n)) continue;
          const t = this.repeatTimes(m, n) * times;
          if (t === 0) continue;
          if (isRootScoped) {
            out.push({ mod: m, times: t, base: n, only: rootEntryOf(n) });
            continue;
          }
          const rest = m.affects!.slice('self.entries'.length).replace(/^\.recursive/, '');
          if (rest.startsWith('.profiles')) continue;
          const match = rest.startsWith('.') ? rest.slice(1) : undefined;
          const base = m.scope ? this.scopeNode(n, m.scope) : n;
          if (base) out.push({ mod: m, times: t, base, match });
        }
        for (const g of groups) {
          if (!this.conditionsPass(g, n)) continue;
          const t = this.repeatTimes(g, n);
          if (t === 0) continue;
          visit(g.modifiers, g.modifierGroups, times * t);
        }
      };
      visit(n.def.entry.modifiers, n.def.entry.modifierGroups, 1);
    }
    return out;
  }

  /** Apply a definition's own modifiers (not the ones aimed at other nodes) to `state`. */
  applyAll(
    mods: Modifier[],
    groups: ModifierGroup[],
    self: Node,
    state: NodeState,
    times: number,
    phase: 'all' | 'category' | 'rest' = 'all',
  ) {
    for (const m of mods) {
      if (m.affects) continue; // profiles/characteristics, or other entries (see collectExternal)
      if (phase !== 'all' && (m.field === 'category') !== (phase === 'category')) continue;
      if (m.scope && m.scope !== 'self') {
        // scope=root-entry on the root entry itself is just "self"; anything else targets
        // another node and is handled by collectExternal.
        if (!(
          m.scope === 'root-entry' &&
          self.kind === 'selection' &&
          self.parent.kind !== 'selection'
        ))
          continue;
      }
      if (!this.conditionsPass(m, self)) continue;
      const t = this.repeatTimes(m, self) * times;
      if (t !== 0) this.applyMod(m, state, t);
    }
    for (const g of groups) {
      if (!this.conditionsPass(g, self)) continue;
      const t = this.repeatTimes(g, self) * times;
      if (t !== 0) this.applyAll(g.modifiers, g.modifierGroups, self, state, t, phase);
    }
  }

  applyMod(m: Modifier, s: NodeState, times: number) {
    const f = m.field;
    const v = m.value;
    if (f === 'hidden') {
      if (m.type === 'set') s.hidden = v === 'true';
      return;
    }
    if (f === 'name') {
      if (m.type === 'set') s.name = v;
      else if (m.type === 'append') s.name = `${s.name}${m.join ?? ' '}${v}`;
      else if (m.type === 'prepend') s.name = `${v}${m.join ?? ' '}${s.name}`;
      return;
    }
    if (f === 'category') {
      if (m.type === 'add') s.categories.add(v);
      else if (m.type === 'remove') {
        s.categories.delete(v);
        if (s.primary === v) s.primary = undefined;
      } else if (m.type === 'set-primary') {
        s.categories.add(v);
        s.primary = v;
      } else if (m.type === 'unset-primary') {
        if (s.primary === v) s.primary = undefined;
      }
      return;
    }
    if (MESSAGE_FIELDS.has(f)) {
      if (m.type === 'add' || m.type === 'set' || m.type === 'append')
        s.messages.push({ level: f as 'error' | 'warning' | 'info', text: v });
      return;
    }
    const target = s.limits.has(f)
      ? s.limits
      : s.costs.has(f) || this.costTypeIds.has(f)
        ? s.costs
        : undefined;
    if (!target || !NUMERIC_TYPES.has(m.type)) return;
    const num = Number(v);
    let cur = target.get(f) ?? 0;
    switch (m.type) {
      case 'set':
        cur = num;
        break;
      case 'increment':
        cur += num * times;
        break;
      case 'decrement':
        cur -= num * times;
        break;
      case 'multiply':
        cur *= num ** times;
        break;
      case 'divide':
        if (num) cur /= num ** times;
        break;
      case 'ceil':
        cur = Math.ceil(cur);
        break;
      case 'floor':
        cur = Math.floor(cur);
        break;
    }
    target.set(f, cur);
  }

  /**
   * How many times a modifier (group) applies: the sum of its `<repeat>`s plus its
   * `type="always"` local condition groups, which New Recruit uses as weighted counts (matching
   * selections / value x repeats, and repeats can be negative). The Big Waaagh! "equal numbers of
   * Ironjawz and Kruleboyz regiments" error is -1 per Ironjawz leader and +1 per Kruleboyz
   * leader, so it applies whenever the total isn't 0. With neither, 1.
   */
  private repeatTimes(
    holder: { repeats: Repeat[]; localConditionGroups: LocalConditionGroup[] },
    self: Node,
  ): number {
    const weighted = holder.localConditionGroups.filter((l) => (l.type as string) === 'always');
    if (!holder.repeats.length && !weighted.length) return 1;
    let total = 0;
    for (const l of weighted)
      if (l.value) total += Math.floor(this.localCount(l, self) / l.value) * (l.repeats ?? 1);
    for (const r of holder.repeats) {
      const scope = this.scopeNode(self, r.scope);
      if (!scope || !r.value) continue;
      const n = this.tally(
        scope,
        r.childId ?? 'any',
        r.field,
        !!r.includeChildSelections,
        !!r.includeChildForces,
      );
      const q = n / r.value;
      total += (r.roundUp ? Math.ceil(q) : Math.floor(q)) * r.repeats;
    }
    return total;
  }

  // -- conditions ----------------------------------------------------------------------------

  conditionsPass(
    g: {
      conditions: Condition[];
      conditionGroups: ConditionGroup[];
      localConditionGroups: LocalConditionGroup[];
    },
    self: Node,
  ): boolean {
    return (
      g.conditions.every((c) => this.condition(c, self)) &&
      g.conditionGroups.every((cg) => this.conditionGroup(cg, self)) &&
      g.localConditionGroups.every((l) => this.localGroup(l, self))
    );
  }

  private conditionGroup(g: ConditionGroup, self: Node): boolean {
    const results = [
      ...g.conditions.map((c) => () => this.condition(c, self)),
      ...g.conditionGroups.map((cg) => () => this.conditionGroup(cg, self)),
      ...g.localConditionGroups.map((l) => () => this.localGroup(l, self)),
    ];
    if (!results.length) return true;
    return g.type === 'or' ? results.some((r) => r()) : results.every((r) => r());
  }

  /** Count the selections in scope that satisfy the group's conditions (each tested as `self`). */
  private localGroup(l: LocalConditionGroup, self: Node): boolean {
    // "always" groups are weighted counts for repeatTimes, not a test.
    if ((l.type as string) === 'always') return true;
    return compare(l.type, this.localCount(l, self), l.value);
  }

  private localCount(l: LocalConditionGroup, self: Node): number {
    const scope = this.scopeNode(self, l.scope);
    if (!scope) return 0;
    let n = 0;
    for (const s of this.gather(scope, !!l.includeChildSelections, !!l.includeChildForces)) {
      const ok =
        l.conditions.every((c) => this.condition(c, s)) &&
        l.conditionGroups.every((cg) => this.conditionGroup(cg, s));
      if (ok) n += count(s);
    }
    return n;
  }

  condition(c: Condition, self: Node): boolean {
    if (c.type === 'instanceOf' || c.type === 'notInstanceOf') {
      const hit = this.instanceInScope(self, c.scope, c.childId ?? '');
      return c.type === 'instanceOf' ? hit : !hit;
    }
    const scope = c.scope === 'ancestor' ? undefined : this.scopeNode(self, c.scope);
    const n = scope
      ? this.tally(
          scope,
          c.childId ?? 'any',
          c.field,
          !!c.includeChildSelections,
          !!c.includeChildForces,
        )
      : 0;
    return compare(c.type, n, c.value);
  }

  private instanceInScope(self: Node, scope: string, id: string): boolean {
    switch (scope) {
      case 'self':
        return this.isInstance(self, id);
      case 'parent':
        return !!self.parent && this.isInstance(self.parent, id);
      case 'ancestor':
        return ancestors(self).some((a) => this.isInstance(a, id));
      case 'force': {
        const f = forceOf(self);
        return !!f && this.isInstance(f, id);
      }
      case 'roster':
        return this.isInstance(rosterOf(self), id);
      case 'root-entry': {
        const r = rootEntryOf(self);
        return !!r && this.isInstance(r, id);
      }
      case 'primary-catalogue':
        return forceOf(self)?.catalogueId === id;
      default: {
        const n = this.scopeNode(self, scope);
        return !!n && this.isInstance(n, id);
      }
    }
  }

  isInstance(n: Node, id: string): boolean {
    if (n.kind === 'selection') {
      if (id === 'any') return true;
      if ('type' in n.def.entry && id === n.def.entry.type) return true;
      return n.ids.has(id) || n.state.categories.has(id);
    }
    if (n.kind === 'force')
      return n.data.entryId === id || n.catalogueId === id || n.state.categories.has(id);
    return id === n.data.gameSystemId;
  }

  /** The node a scope keyword (or ancestor id) refers to from `self`. */
  scopeNode(self: Node, scope: string): Node | undefined {
    switch (scope) {
      case 'self':
        return self;
      case 'parent':
        return self.parent;
      case 'force':
        return forceOf(self);
      case 'roster':
        return rosterOf(self);
      case 'root-entry':
        return rootEntryOf(self);
      case 'primary-catalogue':
        return forceOf(self);
      case 'ancestor':
      case 'model':
      case 'unit':
      case 'upgrade':
        return undefined;
      default: {
        // An id: the nearest ancestor (or self) that is an instance of it.
        let cur: Node | undefined = self;
        while (cur) {
          if (this.isInstance(cur, scope)) return cur;
          cur = cur.parent;
        }
        return undefined;
      }
    }
  }

  /** Selections inside a scope node. */
  *gather(scope: Node, deep: boolean, childForces: boolean): Generator<SelNode> {
    if (scope.kind === 'roster') {
      for (const f of forcesUnder(scope)) yield* selectionsUnder(f, deep);
    } else if (scope.kind === 'force') {
      yield* selectionsUnder(scope, deep);
      if (childForces) for (const f of forcesUnder(scope)) yield* selectionsUnder(f, deep);
    } else {
      yield* selectionsUnder(scope, deep);
    }
  }

  /** How many selections (or forces, or how much of a cost) match `childId` in a scope. */
  tally(scope: Node, childId: string, field: string, deep: boolean, childForces: boolean): number {
    if (field === 'forces') {
      if (scope.kind === 'selection') return 0;
      let n = 0;
      for (const f of forcesUnder(scope)) if (childId === 'any' || this.isInstance(f, childId)) n++;
      return n;
    }
    const isCost = field !== 'selections';
    let n = 0;
    for (const s of this.gather(scope, deep, childForces)) {
      if (childId !== 'any' && !this.isInstance(s, childId)) continue;
      n += isCost ? (s.state.costs.get(field) ?? 0) * count(s) : count(s);
    }
    if (isCost && childId === 'any' && scope.kind !== 'selection') {
      const forces =
        scope.kind === 'roster'
          ? [...forcesUnder(scope)]
          : [scope, ...(childForces ? forcesUnder(scope) : [])];
      for (const f of forces) n += f.state.costs.get(field) ?? 0;
    }
    return n;
  }

  // -- results -------------------------------------------------------------------------------

  /** Total of a cost type for a selection including everything under it. */
  selectionCost(n: SelNode, typeId: string): number {
    let total = (n.state.costs.get(typeId) ?? 0) * count(n);
    for (const c of n.selections) total += this.selectionCost(c, typeId);
    return total;
  }

  forceCost(n: ForceNode, typeId: string): number {
    let total = n.state.costs.get(typeId) ?? 0;
    for (const s of n.selections) total += this.selectionCost(s, typeId);
    for (const f of n.forces) total += this.forceCost(f, typeId);
    return total;
  }

  rosterCost(typeId: string): number {
    return this.root.forces.reduce((t, f) => t + this.forceCost(f, typeId), 0);
  }

  forceConstraints(n: ForceNode): Constraint[] {
    return forceConstraints(n);
  }
}

export function compare(type: string, n: number, v: number): boolean {
  switch (type) {
    case 'lessThan':
      return n < v;
    case 'greaterThan':
      return n > v;
    case 'equalTo':
      return n === v;
    case 'notEqualTo':
      return n !== v;
    case 'atLeast':
      return n >= v;
    case 'atMost':
      return n <= v;
    default:
      return false;
  }
}
