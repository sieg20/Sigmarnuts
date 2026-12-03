/**
 * Constraint checking and "what can I add here?", on top of an evaluated roster.
 */
import type { Constraint, ForceEntry, ForceEntryLink } from '@aos/bsdata';
import type { DefNode } from './catalog.ts';
import type { Evaluator, ForceNode, Node, NodeState, RosterNode, SelNode } from './engine.ts';

export interface Issue {
  level: 'error' | 'warning' | 'info';
  text: string;
  /** The force or selection the issue is about, when there is one. */
  nodeId?: string;
}

type Container = ForceNode | SelNode;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Upstream keyword categories are upper case ("FACTION TERRAIN"); show them as titles. */
export function displayName(name: string): string {
  if (name !== name.toUpperCase() || !/[A-Z]/.test(name)) return name;
  return name
    .toLowerCase()
    .replace(/(^|[\s(\-/])(\w)/g, (_, a: string, b: string) => a + b.toUpperCase());
}

const article = (word: string) => (/^[aeiou]/i.test(word) ? 'an' : 'a');

function describe(k: Constraint, value: number, n: number, rawWhat: string, scope: Node): string {
  const what = displayName(rawWhat);
  if (scope.kind === 'roster') {
    if (k.type === 'max' && value === 0) return `${what} can't be taken in your army.`;
    if (k.type === 'max') return `${what}: at most ${value} per army (you have ${n}).`;
    if (k.type === 'min' && value === 1 && n === 0)
      return `Your army needs ${article(what)} ${what}.`;
    if (k.type === 'min') return `${what}: your army needs at least ${value} (you have ${n}).`;
    return `${what}: your army needs exactly ${value} (you have ${n}).`;
  }
  const where = displayName(scope.state.name);
  // Choices inside a unit or upgrade ("choose 2 Battle Tactic Cards").
  if (scope.kind === 'selection') {
    if (k.type === 'max' && value === 0) return `${where}: ${what} can't be taken.`;
    if (k.type === 'max') return `${where}: choose at most ${value} ${what} (${n} chosen).`;
    if (k.type === 'min') return `${where}: choose ${value} ${what} (${n} chosen).`;
    return `${where}: choose exactly ${value} ${what} (${n} chosen).`;
  }
  if (k.type === 'max' && value === 0) return `${what} can't be taken in ${where}.`;
  if (k.type === 'max') return `${where} can include at most ${value} ${what} (it has ${n}).`;
  if (k.type === 'min') return `${where} needs at least ${value} ${what} (it has ${n}).`;
  return `${where} needs exactly ${value} ${what} (it has ${n}).`;
}

function violated(type: Constraint['type'], n: number, value: number): boolean {
  if (type === 'min') return n < value;
  if (type === 'max') return n > value;
  return n !== value;
}

export class Checker {
  readonly ev: Evaluator;
  readonly issues: Issue[] = [];
  private seen = new Set<string>();

  constructor(ev: Evaluator) {
    this.ev = ev;
  }

  private add(issue: Issue, key = `${issue.level}|${issue.nodeId ?? ''}|${issue.text}`) {
    if (this.seen.has(key)) return;
    this.seen.add(key);
    this.issues.push(issue);
  }

  run(): Issue[] {
    const ev = this.ev;
    for (const p of ev.problems) this.add({ level: 'warning', text: p.text, nodeId: p.nodeId });

    this.checkChildForces(
      ev.root,
      undefined,
      ev.cat.rootForces().map((entry) => ({ entry })),
    );

    for (const n of ev.order) {
      for (const m of n.state.messages) this.add({ level: m.level, text: m.text, nodeId: n.id });
      if (n.kind === 'force') this.checkForce(n);
      else this.checkSelection(n);
    }

    for (const [typeId, limit] of Object.entries(ev.root.data.costLimits)) {
      if (limit < 0) continue;
      const total = ev.rosterCost(typeId);
      if (total > limit) {
        const name = ev.cat.ds.gameSystem.costTypes.find((c) => c.id === typeId)?.name ?? typeId;
        this.add({
          level: 'error',
          text: `Your army is ${total} ${name}, over the ${limit} ${name} limit.`,
        });
      }
    }
    return this.issues;
  }

  // -- forces --------------------------------------------------------------------------------

  private checkForce(f: ForceNode) {
    const ev = this.ev;
    if (f.state.hidden) {
      this.add({
        level: 'error',
        text: `${f.state.name} isn't available for this army.`,
        nodeId: f.id,
      });
    }

    // The force's own limits ("a regiment has at most 4 units").
    for (const k of ev.forceConstraints(f)) {
      const value = f.state.limits.get(k.id) ?? k.value;
      if (value < 0) continue;
      if (k.field === 'selections' && k.scope === 'self') {
        const n = [...ev.gather(f, !!k.includeChildSelections, false)].reduce(
          (t, s) => t + s.data.number,
          0,
        );
        if (violated(k.type, n, value)) {
          const text =
            k.type === 'max'
              ? `${f.state.name} can include at most ${plural(value, 'unit')} (it has ${n}).`
              : `${f.state.name} needs at least ${plural(value, 'unit')} (it has ${n}).`;
          this.add({ level: 'error', text, nodeId: f.id }, `${k.id}|${f.id}`);
        }
      } else {
        this.checkForceCount(k, value, f.def, f.parent);
      }
    }

    // Category limits ("exactly one Regimental Leader").
    for (const c of f.def.categoryLinks) {
      for (const k of c.constraints) {
        const value = f.state.limits.get(k.id) ?? k.value;
        if (value < 0) continue;
        const scope = k.scope === 'self' ? f : ev.scopeNode(f, k.scope);
        if (!scope) continue;
        const n = ev.tally(
          scope,
          c.targetId,
          k.field,
          !!k.includeChildSelections,
          !!k.includeChildForces,
        );
        if (violated(k.type, n, value)) {
          const what = ev.cat.ds.lookup(f.catalogueId, c.targetId)?.name ?? c.name;
          this.add(
            {
              level: 'error',
              text: describe(k, value, n, what, scope),
              nodeId: scope.kind === 'roster' ? undefined : scope.id,
            },
            `${k.id}|${scope.id}`,
          );
        }
      }
    }

    this.checkLimitedCategories(f);
    this.checkChildForces(f, f.def, ev.cat.childForces(f.def));
    this.checkDefs(f, this.rootDefsFor(f));
  }

  /**
   * Limits written on a category itself, counted in this force. Upstream uses them for units
   * that may only join a regiment led by certain leaders: such a unit gets the category (e.g.
   * "Stormcast Exemplar") as a non-leader in a regiment, and the category allows none per force
   * unless one of those leaders leads it. Only categories someone in the force has are checked.
   */
  private checkLimitedCategories(f: ForceNode) {
    const ev = this.ev;
    for (const c of ev.cat.limitedCategories(f.catalogueId)) {
      const holders = [...ev.gather(f, true, false)].filter((s) => s.state.categories.has(c.id));
      if (!holders.length) continue;
      const limits = ev.categoryLimits(c, f);
      for (const k of c.constraints) {
        if (k.field !== 'selections' || k.scope !== 'force') continue;
        const value = limits.get(k.id) ?? k.value;
        if (value < 0) continue;
        const n = ev.tally(f, c.id, k.field, !!k.includeChildSelections, !!k.includeChildForces);
        if (!violated(k.type, n, value)) continue;
        const text =
          k.type === 'max' && value === 0
            ? `${displayName(c.name)}: this regiment's leader doesn't allow one.`
            : describe(k, value, n, c.name, f);
        for (const s of holders)
          this.add({ level: 'error', text, nodeId: s.id }, `${k.id}|${f.id}|${s.id}`);
      }
    }
  }

  /** Count-of-forces constraints ("at most 5 regiments", "at most 1 battle pack"). */
  private checkForceCount(
    k: Constraint,
    value: number,
    def: ForceEntry,
    parent: RosterNode | ForceNode,
  ) {
    const ev = this.ev;
    if (k.field !== 'forces' && k.field !== 'selections') return;
    const scope: Node | undefined =
      k.scope === 'parent' ? parent : (ev.scopeNode(parent, k.scope) ?? ev.root);
    if (!scope || scope.kind === 'selection') return;
    const n = ev.tally(scope, def.id, 'forces', false, true);
    if (!violated(k.type, n, value)) return;
    const text =
      k.type === 'max'
        ? value === 1
          ? `Your army can include only one ${def.name}.`
          : `Your army can include at most ${value} ${def.name} (it has ${n}).`
        : `Your army needs at least ${value} ${def.name} (it has ${n}).`;
    this.add({ level: 'error', text }, `${k.id}|${scope.id}`);
  }

  /** Min constraints of child forces that haven't been added ("you need a Regiment"). */
  private checkChildForces(
    parent: RosterNode | ForceNode,
    _parentDef: ForceEntry | undefined,
    defs: { entry: ForceEntry; link?: ForceEntryLink }[],
  ) {
    const ev = this.ev;
    if (parent.kind === 'roster' && !parent.forces.length) return;
    for (const { entry, link } of defs) {
      const constraints = [...entry.constraints, ...(link?.constraints ?? [])];
      if (!constraints.some((k) => k.type !== 'max')) continue;
      if (parent.forces.some((f) => f.data.entryId === entry.id)) continue; // checked as a force
      const catalogueId = parent.kind === 'force' ? parent.catalogueId : '';
      const cand = ev.candidateForce(entry, link, parent, catalogueId);
      if (cand.state.hidden) continue;
      for (const k of constraints) {
        if (k.type === 'max') continue;
        const value = cand.state.limits.get(k.id) ?? k.value;
        if (value <= 0 || (k.field === 'selections' && k.scope === 'self')) continue;
        this.checkForceCount(k, value, entry, parent);
      }
    }
  }

  /** Root entries that belong in a force: those whose primary category the force has. */
  private rootDefsFor(f: ForceNode): DefNode[] {
    return this.ev.cat.roots(f.catalogueId).filter((d) => {
      if (f.selections.some((s) => s.def === d)) return true;
      const primary = d.entry.categoryLinks.find((c) => c.primary)?.targetId;
      return !!primary && f.state.categories.has(primary);
    });
  }

  // -- selections ----------------------------------------------------------------------------

  private checkSelection(s: SelNode) {
    const ev = this.ev;
    const unavailable = (n: SelNode): boolean =>
      n.state.hidden || n.groupHidden || (n.parent.kind === 'selection' && unavailable(n.parent));
    if (unavailable(s)) {
      // Report it once, on the outermost unavailable selection; skip what's inside it.
      if (!(s.parent.kind === 'selection' && unavailable(s.parent)))
        this.add({ level: 'error', text: `${s.state.name} can't be taken here.`, nodeId: s.id });
      return;
    }
    if (
      s.parent.kind === 'force' &&
      s.state.primary &&
      !s.force.state.categories.has(s.state.primary)
    ) {
      const cat =
        ev.cat.ds.lookup(s.force.catalogueId, s.state.primary)?.name ?? 'this kind of unit';
      this.add({
        level: 'error',
        text: `${s.state.name} (${cat}) can't be taken in ${s.force.state.name}.`,
        nodeId: s.id,
      });
    }
    this.checkDefs(s, ev.cat.children(s.def));
  }

  /** Check the constraints of every child definition of a container. */
  private checkDefs(container: Container, defs: DefNode[]) {
    const ev = this.ev;
    for (const d of defs) {
      if (d.kind === 'group') {
        const members = container.selections.filter((s) => s.def.groups.includes(d));
        const gs = ev.groupState(d, container);
        if (gs.hidden && !members.length) continue;
        const inGroup = (s: SelNode) => s.def.groups.some((g) => g.entry.id === d.entry.id);
        for (const k of d.entry.constraints)
          this.checkConstraint(k, gs, container, inGroup, gs.name);
        this.checkDefs(container, ev.cat.children(d));
        continue;
      }
      const existing = container.selections.filter((s) => s.def === d);
      let state: NodeState;
      if (existing.length) state = existing[0]!.state;
      else {
        if (!d.entry.constraints.some((k) => k.type !== 'max')) continue;
        const cand = ev.candidate(d, container);
        if (cand.state.hidden || cand.groupHidden) continue;
        state = cand.state;
      }
      const isThis = (s: SelNode) => s.def.entry.id === d.entry.id;
      for (const k of d.entry.constraints) {
        if (k.scope === 'self') {
          for (const s of existing) {
            const value = s.state.limits.get(k.id) ?? k.value;
            if (value >= 0 && violated(k.type, s.data.number, value))
              this.add(
                {
                  level: 'error',
                  text: describe(k, value, s.data.number, s.state.name, s),
                  nodeId: s.id,
                },
                `${k.id}|${s.id}`,
              );
          }
          continue;
        }
        const match = k.shared === false ? (s: SelNode) => s.def === d : isThis;
        this.checkConstraint(k, state, container, match, state.name);
      }
    }
  }

  private checkConstraint(
    k: Constraint,
    state: NodeState,
    container: Container,
    match: (s: SelNode) => boolean,
    what: string,
  ) {
    const ev = this.ev;
    let value = state.limits.get(k.id) ?? k.value;
    if (value < 0) return;
    const scope: Node | undefined =
      k.scope === 'parent' ? container : ev.scopeNode(container, k.scope);
    if (!scope) return;
    if (k.scope === 'parent' && container.kind === 'selection') value *= container.data.number;
    const n = this.countMatching(
      scope,
      match,
      k.field,
      !!k.includeChildSelections,
      !!k.includeChildForces,
    );
    if (!violated(k.type, n, value)) return;
    // Missing required models/weapons is something the builder fills in; don't shout about it
    // unless the parent itself is a real choice.
    this.add(
      {
        level: 'error',
        text: describe(k, value, n, what, scope),
        nodeId: scope.kind === 'roster' ? undefined : scope.id,
      },
      `${k.id}|${scope.id}`,
    );
  }

  countMatching(
    scope: Node,
    match: (s: SelNode) => boolean,
    field: string,
    deep: boolean,
    cf: boolean,
  ): number {
    const ev = this.ev;
    let n = 0;
    for (const s of ev.gather(scope, deep, cf)) {
      if (!match(s)) continue;
      n += field === 'selections' ? s.data.number : (s.state.costs.get(field) ?? 0) * s.data.number;
    }
    return n;
  }
}

// ---------------------------------------------------------------------------------------------
// What can be added

export interface Choice {
  /** Pass to `addSelection` as the entry id. */
  entryId: string;
  def: DefNode;
  name: string;
  /** Primary category id (for grouping in the UI). */
  primary?: string;
  /** Cost per selection by cost type id. */
  costs: Record<string, number>;
  /** Groups the entry sits in, outermost first (for grouping enhancements etc.). */
  groups: string[];
  /** Why it can't be added right now (a max limit reached), if so. */
  blocked?: string;
  /** Whether the limit is the entry's own or one of its groups' (a pick-one slot that's full). */
  blockedBy?: 'entry' | 'group';
}

/** Entries whose count is fixed by the data (a unit's models, their weapons): not a choice. */
export function isFixed(d: DefNode): boolean {
  const mins = d.entry.constraints.filter((k) => k.scope === 'parent' && k.type === 'min');
  const maxes = d.entry.constraints.filter((k) => k.scope === 'parent' && k.type === 'max');
  return mins.some((a) => a.value > 0 && maxes.some((b) => b.value === a.value));
}

/** Entries that can be added to a force or selection right now. */
export function choices(ev: Evaluator, containerId: string): Choice[] {
  const container = ev.byId.get(containerId);
  if (!container) return [];
  const checker = new Checker(ev);
  const defs =
    container.kind === 'force'
      ? ev.cat.roots(container.catalogueId)
      : ev.cat.entries(ev.cat.children(container.def));
  const out: Choice[] = [];
  for (const d of container.kind === 'force' ? defs.filter((x) => x.kind === 'entry') : defs) {
    if (container.kind === 'force' && d.kind === 'group') continue;
    if (container.kind === 'selection' && isFixed(d)) continue;
    const cand = ev.candidate(d, container);
    if (cand.state.hidden || cand.groupHidden) continue;
    if (container.kind === 'force') {
      if (!cand.state.primary || !container.state.categories.has(cand.state.primary)) continue;
    }
    // Would one more break a max limit on the entry or its groups?
    let blocked: string | undefined;
    let blockedBy: Choice['blockedBy'];
    const own = d.entry.constraints.length;
    const limits: [Constraint, NodeState, (s: SelNode) => boolean][] = [
      ...d.entry.constraints.map((k): [Constraint, NodeState, (s: SelNode) => boolean] => [
        k,
        cand.state,
        (s) => s.def.entry.id === d.entry.id,
      ]),
      ...d.groups.flatMap((g) => {
        const gs = ev.groupState(g, container);
        return g.entry.constraints.map((k): [Constraint, NodeState, (s: SelNode) => boolean] => [
          k,
          gs,
          (s) => s.def.groups.some((x) => x.entry.id === g.entry.id),
        ]);
      }),
    ];
    for (const [i, [k, st, match]] of limits.entries()) {
      if (k.type === 'min' || k.scope === 'self') continue;
      let value = st.limits.get(k.id) ?? k.value;
      if (value < 0) continue;
      const scope: Node | undefined =
        k.scope === 'parent' ? container : ev.scopeNode(container, k.scope);
      if (!scope) continue;
      if (k.scope === 'parent' && container.kind === 'selection') value *= container.data.number;
      const n = checker.countMatching(
        scope,
        match,
        k.field,
        !!k.includeChildSelections,
        !!k.includeChildForces,
      );
      if (k.field === 'selections' ? n + 1 > value : n + (st.costs.get(k.field) ?? 0) > value) {
        blocked =
          value === 0
            ? 'Not allowed here'
            : scope.kind === 'roster'
              ? `Limit of ${value} per army reached`
              : `Limit of ${value} reached`;
        blockedBy = i < own ? 'entry' : 'group';
        break;
      }
    }
    // The force's own size limit ("a regiment has at most 4 units").
    if (!blocked && container.kind === 'force') {
      for (const k of ev.forceConstraints(container)) {
        if (k.type === 'min' || k.field !== 'selections' || k.scope !== 'self') continue;
        const value = container.state.limits.get(k.id) ?? k.value;
        if (value < 0) continue;
        let n = 0;
        for (const s of ev.gather(container, !!k.includeChildSelections, false)) n += s.data.number;
        if (n + 1 > value) {
          blocked = `${displayName(container.state.name)} is full (${plural(value, 'unit')})`;
          blockedBy = 'entry';
          break;
        }
      }
    }
    // Categories with limits of their own ("Stormcast Exemplar: only under certain leaders").
    const force = container.kind === 'force' ? container : container.force;
    if (!blocked && force) {
      for (const c of ev.cat.limitedCategories(force.catalogueId)) {
        if (!cand.state.categories.has(c.id)) continue;
        const values = ev.categoryLimits(c, force);
        for (const k of c.constraints) {
          if (k.type === 'min' || k.field !== 'selections' || k.scope !== 'force') continue;
          const value = values.get(k.id) ?? k.value;
          if (value < 0) continue;
          const n = ev.tally(force, c.id, k.field, !!k.includeChildSelections, false);
          if (n + 1 > value) {
            blocked = value === 0 ? 'Not allowed with this leader' : `Limit of ${value} reached`;
            blockedBy = 'entry';
            break;
          }
        }
        if (blocked) break;
      }
    }
    out.push({
      entryId: d.id,
      def: d,
      name: cand.state.name,
      primary: cand.state.primary,
      costs: Object.fromEntries(cand.state.costs),
      groups: d.groups.map((g) => g.entry.name),
      blocked,
      blockedBy,
    });
  }
  return out;
}

export interface ForceChoice {
  /** Pass to `addForce` as the entry id. */
  entryId: string;
  /** Catalogue the new force would use (pass to `addForce`). */
  catalogueId: string;
  name: string;
  /** Why it can't be added right now (a max limit reached), if so. */
  blocked?: string;
}

/**
 * Child forces that can be added under a force right now. `catalogueFor` picks the catalogue
 * a child force takes its units from (the parent's, unless the data says otherwise).
 */
export function forceChoices(
  ev: Evaluator,
  parentForceId: string,
  catalogueFor: (forceEntryId: string, parentCatalogueId: string) => string = (_, c) => c,
): ForceChoice[] {
  const parent = ev.byId.get(parentForceId);
  if (!parent || parent.kind !== 'force') return [];
  const out: ForceChoice[] = [];
  for (const { entry, link } of ev.cat.childForces(parent.def)) {
    const catalogueId = catalogueFor(entry.id, parent.catalogueId);
    const cand = ev.candidateForce(entry, link, parent, catalogueId);
    if (cand.state.hidden) continue;
    let blocked: string | undefined;
    for (const k of ev.forceConstraints(cand)) {
      if (k.type === 'min' || k.scope === 'self') continue;
      if (k.field !== 'forces' && k.field !== 'selections') continue;
      const value = cand.state.limits.get(k.id) ?? k.value;
      if (value < 0) continue;
      const scope: Node | undefined =
        k.scope === 'parent' ? parent : (ev.scopeNode(parent, k.scope) ?? ev.root);
      if (!scope || scope.kind === 'selection') continue;
      const n = ev.tally(scope, entry.id, 'forces', false, true);
      if (n + 1 > value) {
        blocked = value === 0 ? 'Not allowed' : `Limit of ${value} reached`;
        break;
      }
    }
    out.push({ entryId: entry.id, catalogueId, name: cand.state.name, blocked });
  }
  return out;
}
