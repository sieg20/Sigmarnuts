/**
 * Roster edits. Every function returns a new roster (the input is never mutated), already
 * normalised: required models/weapons/defaults are filled in and counts follow their limits.
 */
import type { Catalog, DefNode } from './catalog.ts';
import { choices } from './check.ts';
import { Evaluator, type ForceNode, type SelNode } from './engine.ts';
import { newId, type Force, type Roster, type Selection } from './model.ts';

export interface NewRosterOptions {
  name: string;
  /** Catalogue (faction or Army of Renown) id. */
  catalogueId: string;
  /** Top-level force entry (battle pack) id. */
  forceEntryId: string;
  costLimits?: Record<string, number>;
}

export function createRoster(cat: Catalog, o: NewRosterOptions): Roster {
  const roster: Roster = {
    id: newId(),
    name: o.name,
    gameSystemId: cat.gameSystemId,
    costLimits: o.costLimits ?? {},
    forces: [newForce(o.forceEntryId, o.catalogueId)],
  };
  return normalize(cat, roster);
}

function newForce(entryId: string, catalogueId: string): Force {
  return { id: newId(), entryId, catalogueId, selections: [], forces: [] };
}

function newSelection(entryId: string, number = 1): Selection {
  return { id: newId(), entryId, number, selections: [] };
}

type Found =
  | { kind: 'force'; node: Force; parent: Force | Roster }
  | { kind: 'selection'; node: Selection; parent: Force | Selection };

function find(r: Roster, id: string): Found | undefined {
  const inSel = (parent: Force | Selection, list: Selection[]): Found | undefined => {
    for (const s of list) {
      if (s.id === id) return { kind: 'selection', node: s, parent };
      const hit = inSel(s, s.selections);
      if (hit) return hit;
    }
    return undefined;
  };
  const inForce = (parent: Force | Roster, list: Force[]): Found | undefined => {
    for (const f of list) {
      if (f.id === id) return { kind: 'force', node: f, parent };
      const hit = inSel(f, f.selections) ?? inForce(f, f.forces);
      if (hit) return hit;
    }
    return undefined;
  };
  return inForce(r, r.forces);
}

/** Add a child force (e.g. a Regiment) under a force. */
export function addForce(
  cat: Catalog,
  roster: Roster,
  parentForceId: string,
  entryId: string,
  catalogueId?: string,
): { roster: Roster; id: string } {
  const r = structuredClone(roster);
  const hit = find(r, parentForceId);
  if (!hit || hit.kind !== 'force') throw new Error(`No force ${parentForceId}`);
  const f = newForce(entryId, catalogueId ?? hit.node.catalogueId);
  hit.node.forces.push(f);
  return { roster: normalize(cat, r), id: f.id };
}

/** Add a selection under a force (root entry) or under another selection. */
export function addSelection(
  cat: Catalog,
  roster: Roster,
  parentId: string,
  entryId: string,
  number = 1,
): { roster: Roster; id: string } {
  const r = structuredClone(roster);
  const hit = find(r, parentId);
  if (!hit) throw new Error(`No force or selection ${parentId}`);
  const s = newSelection(entryId, number);
  hit.node.selections.push(s);
  return { roster: normalize(cat, r), id: s.id };
}

/** Remove a force or selection (and everything under it). */
export function remove(cat: Catalog, roster: Roster, id: string): Roster {
  const r = structuredClone(roster);
  const hit = find(r, id);
  if (!hit) return roster;
  if (hit.kind === 'force') {
    const list = hit.parent.forces;
    list.splice(list.indexOf(hit.node), 1);
  } else {
    hit.parent.selections.splice(hit.parent.selections.indexOf(hit.node), 1);
  }
  return normalize(cat, r);
}

/**
 * Replace selections with a new one under the same parent in one step (swapping a weapon or
 * an enhancement): normalising in between would refill the slot with a default first.
 */
export function swapSelection(
  cat: Catalog,
  roster: Roster,
  removeIds: string[],
  parentId: string,
  entryId: string,
): { roster: Roster; id: string } {
  const r = structuredClone(roster);
  for (const id of removeIds) {
    const hit = find(r, id);
    if (hit?.kind === 'selection')
      hit.parent.selections.splice(hit.parent.selections.indexOf(hit.node), 1);
  }
  const hit = find(r, parentId);
  if (!hit) throw new Error(`No force or selection ${parentId}`);
  const s = newSelection(entryId);
  hit.node.selections.push(s);
  return { roster: normalize(cat, r), id: s.id };
}

export function setNumber(cat: Catalog, roster: Roster, id: string, number: number): Roster {
  const r = structuredClone(roster);
  const hit = find(r, id);
  if (!hit || hit.kind !== 'selection') return roster;
  hit.node.number = Math.max(1, Math.floor(number));
  return normalize(cat, r);
}

/** Move a selection to a force (or to another position in the same one). */
export function moveSelection(
  cat: Catalog,
  roster: Roster,
  id: string,
  toForceId: string,
  index?: number,
): Roster {
  const r = structuredClone(roster);
  const hit = find(r, id);
  const to = find(r, toForceId);
  if (!hit || hit.kind !== 'selection' || !to || to.kind !== 'force') return roster;
  hit.parent.selections.splice(hit.parent.selections.indexOf(hit.node), 1);
  const list = to.node.selections;
  list.splice(index ?? list.length, 0, hit.node);
  return normalize(cat, r);
}

export interface MoveTarget {
  forceId: string;
  /** Why the unit can't go there right now (the regiment is full, the leader doesn't allow it). */
  blocked?: string;
}

/**
 * Where a unit in a force could be moved: every other force whose "what can I add" offers the
 * same entry. It's judged as if the unit had already left its force, so its own count doesn't
 * block it (a unique hero, a "1 per army" unit). Forces that don't offer the entry at all (a
 * Regiment of Renown, the army's top force) aren't listed.
 */
export function moveTargets(cat: Catalog, roster: Roster, id: string): MoveTarget[] {
  const r = structuredClone(roster);
  const hit = find(r, id);
  if (!hit || hit.kind !== 'selection' || !('forces' in hit.parent)) return [];
  const from = hit.parent;
  from.selections.splice(from.selections.indexOf(hit.node), 1);
  const ev = new Evaluator(cat, r);
  const out: MoveTarget[] = [];
  const visit = (list: ForceNode[]) => {
    for (const f of list) {
      if (f.id !== from.id && !f.state.hidden) {
        const c = choices(ev, f.id).find((x) => x.entryId === hit.node.entryId);
        if (c) out.push({ forceId: f.id, blocked: c.blocked });
      }
      visit(f.forces);
    }
  };
  visit(ev.root.forces);
  return out;
}

export function rename(roster: Roster, name: string): Roster {
  return { ...roster, name };
}

// ---------------------------------------------------------------------------------------------

/**
 * Fill in what the data requires automatically: models and weapons with a fixed count
 * (min constraints scoped to the parent), group defaults, and mandatory force-level entries
 * (battle tactic cards). Also trims counts above a parent-scoped max (e.g. after removing
 * "Reinforced"). Mutates and returns `roster`.
 */
export function normalize(cat: Catalog, roster: Roster): Roster {
  for (let pass = 0; pass < 8; pass++) {
    const ev = new Evaluator(cat, roster);
    let changed = false;
    for (const n of ev.order) {
      if (n.kind === 'selection') changed = fillSelection(ev, n) || changed;
      else changed = fillForce(ev, n) || changed;
    }
    if (!changed) break;
  }
  return roster;
}

function sumNumbers(list: SelNode[]) {
  return list.reduce((t, s) => t + s.data.number, 0);
}

function fillSelection(ev: Evaluator, n: SelNode): boolean {
  if (n.state.hidden || n.groupHidden) return false;
  let changed = false;
  const visit = (defs: DefNode[]) => {
    for (const d of defs) {
      if (d.kind === 'group') {
        const gs = ev.groupState(d, n);
        if (gs.hidden) continue;
        visit(ev.cat.children(d));
        const def = d.entry as { defaultSelectionEntryId?: string };
        const min = d.entry.constraints.find((k) => k.type === 'min' && k.scope === 'parent');
        if (!min) continue;
        const want = (gs.limits.get(min.id) ?? min.value) * n.data.number;
        const members = n.selections.filter((s) => s.def.groups.includes(d));
        const have = sumNumbers(members);
        if (want > have) {
          // The group's default, else, for a pick-one slot (a weapon loadout), its first
          // available option: a legal starting loadout the user can swap. Bigger picks
          // ("choose 2 battle tactic cards") are left to the user.
          const options = ev.cat.entries(ev.cat.children(d));
          const target =
            options.find(
              (x) =>
                x.id === def.defaultSelectionEntryId || x.entry.id === def.defaultSelectionEntryId,
            ) ??
            (min.value === 1
              ? options.find((x) => {
                  const c = ev.candidate(x, n);
                  return !c.state.hidden && !c.groupHidden;
                })
              : undefined);
          if (target) {
            const existing = members.find((s) => s.def === target);
            if (existing) existing.data.number += want - have;
            else n.data.selections.push(newSelection(target.id, want - have));
            changed = true;
          }
        }
        continue;
      }
      const parentScoped = d.entry.constraints.filter(
        (k) => k.scope === 'parent' && k.field === 'selections',
      );
      if (!parentScoped.length) continue;
      const existing = n.selections.filter((s) => s.def.entry.id === d.entry.id);
      let state = existing[0]?.state;
      if (!state) {
        const cand = ev.candidate(d, n);
        if (cand.state.hidden || cand.groupHidden) continue;
        state = cand.state;
      }
      // Kept current while applying the constraints: some entries repeat the same min/max
      // (The Burning Head's Flaming Maw), and acting on a stale count added 2, then trimmed to 0.
      let have = sumNumbers(existing);
      for (const k of parentScoped) {
        const value = (state.limits.get(k.id) ?? k.value) * n.data.number;
        if (k.type === 'min' && have < value) {
          const own = existing.find((s) => s.def === d);
          if (own) own.data.number += value - have;
          else n.data.selections.push(newSelection(d.id, value - have));
          have = value;
          changed = true;
        } else if (k.type === 'max' && value >= 0 && have > value && existing.length) {
          let extra = have - value;
          for (const s of [...existing].reverse()) {
            if (!extra) break;
            const take = Math.min(extra, s.data.number);
            s.data.number -= take;
            extra -= take;
            if (s.data.number === 0) n.data.selections.splice(n.data.selections.indexOf(s.data), 1);
          }
          have = value;
          changed = true;
        }
      }
    }
  };
  visit(ev.cat.children(n.def));
  return changed;
}

function fillForce(ev: Evaluator, f: ForceNode): boolean {
  if (f.state.hidden) return false;
  let changed = false;
  for (const d of ev.cat.roots(f.catalogueId)) {
    if (d.kind !== 'entry') continue;
    const mins = d.entry.constraints.filter((k) => k.type === 'min' && k.field === 'selections');
    if (!mins.length) continue;
    const cand = ev.candidate(d, f);
    if (cand.state.hidden || cand.groupHidden) continue;
    if (!cand.state.primary || !f.state.categories.has(cand.state.primary)) continue;
    for (const k of mins) {
      const value = cand.state.limits.get(k.id) ?? k.value;
      if (value <= 0) continue;
      const scope = k.scope === 'parent' || k.scope === 'self' ? f : ev.scopeNode(f, k.scope);
      if (!scope) continue;
      let have = 0;
      for (const s of ev.gather(scope, !!k.includeChildSelections, !!k.includeChildForces))
        if (s.def.entry.id === d.entry.id) have += s.data.number;
      if (have < value) {
        // Units are separate selections (each has its own options); upgrades can stack.
        const isUnit = 'type' in d.entry && d.entry.type === 'unit';
        if (isUnit) for (let i = have; i < value; i++) f.data.selections.push(newSelection(d.id));
        else f.data.selections.push(newSelection(d.id, value - have));
        changed = true;
        break;
      }
    }
  }
  return changed;
}
