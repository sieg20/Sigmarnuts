/**
 * Turns an evaluated roster into what the editor shows: army options, forces (regiments,
 * auxiliaries, Regiments of Renown) with their units, totals and issues placed on the row
 * they're about. Pure functions over the engine's node tree.
 */
import type { RosterIndex } from '@aos/aos-data/schema';
import {
  displayName,
  forceChoices,
  isFixed,
  type Evaluation,
  type Evaluator,
  type ForceChoice,
  type ForceNode,
  type Issue,
  type SelNode,
} from '@aos/roster';
import { POINTS } from './types';

export type ForceKind = 'regiment' | 'auxiliary' | 'renown' | 'other';

/** An issue with the row (selection or force id) it is shown on, if any. */
export type PlacedIssue = Issue & { row?: string };

export interface SelectionView {
  id: string;
  name: string;
  /** The entry's own id (not the link's): warscrolls are keyed by it. */
  entryId: string;
  isUnit: boolean;
  /** Primary category name as written upstream ("Army Composition", "Configuration"). */
  category?: string;
  points: number;
  general: boolean;
  /** Models in the unit (0 when the entry has no model children). */
  models: number;
  /** Options picked inside it (upgrades, enhancements, weapon choices), "Name ×n". */
  details: string[];
  /**
   * Its direct picks only (a lore, not the lore's spells; the chosen tactic cards). Used for
   * army options.
   */
  picks: string[];
  issues: PlacedIssue[];
}

export interface ForceView {
  id: string;
  kind: ForceKind;
  /** "Regiment 2", "Auxiliary Units", or the Regiment of Renown's name. */
  label: string;
  points: number;
  selections: SelectionView[];
  issues: PlacedIssue[];
}

export interface ListView {
  topId: string;
  catalogueId: string;
  points: number;
  limit: number | undefined;
  /** Army-wide picks in the top force: battle formation, lores, tactics, faction terrain. */
  armyOptions: SelectionView[];
  forces: ForceView[];
  addable: (ForceChoice & { kind: ForceKind })[];
  /** Every issue, errors first, with the row it's shown on. */
  issues: PlacedIssue[];
  errorCount: number;
}

const isUnitNode = (n: SelNode) => 'type' in n.def.entry && n.def.entry.type === 'unit';
const isModel = (n: SelNode) => 'type' in n.def.entry && n.def.entry.type === 'model';

export function forceKind(index: RosterIndex, entryId: string, name: string): ForceKind {
  if (index.regimentOfRenownForces.includes(entryId)) return 'renown';
  if (/^regiment$/i.test(name)) return 'regiment';
  if (/^aux/i.test(name)) return 'auxiliary';
  return 'other';
}

export function catalogueFor(index: RosterIndex) {
  return (forceEntryId: string, parentCatalogueId: string) =>
    index.regimentOfRenownForces.includes(forceEntryId) && index.regimentsOfRenownId
      ? index.regimentsOfRenownId
      : parentCatalogueId;
}

/** The row an issue belongs on: its top-level selection, or its force. */
function rowOf(ev: Evaluator, nodeId: string | undefined): string | undefined {
  if (!nodeId) return undefined;
  let n = ev.byId.get(nodeId);
  while (n && n.kind === 'selection' && n.parent.kind === 'selection') n = n.parent;
  return n?.id;
}

function selectionView(
  ev: Evaluator,
  n: SelNode,
  issues: Map<string, PlacedIssue[]>,
): SelectionView {
  let general = false;
  let models = 0;
  const details: string[] = [];
  const visit = (s: SelNode, depth: number) => {
    for (const c of s.selections) {
      if (c.state.hidden) continue;
      if (c.state.name === 'General') general = true;
      else if (isModel(c)) {
        if (depth === 0) models += c.data.number;
      } else if (!isFixed(c.def)) {
        details.push(c.data.number > 1 ? `${c.state.name} ×${c.data.number}` : c.state.name);
      }
      visit(c, depth + 1);
    }
  };
  visit(n, 0);
  const picks = n.selections
    .filter((c) => !c.state.hidden && !isModel(c) && c.state.name !== 'General')
    .map((c) => (c.data.number > 1 ? `${c.state.name} ×${c.data.number}` : c.state.name));
  return {
    id: n.id,
    name: n.state.name,
    entryId: n.def.entry.id,
    isUnit: isUnitNode(n),
    category: n.state.primary && ev.cat.ds.categoryName(n.force.catalogueId, n.state.primary),
    points: ev.selectionCost(n, POINTS),
    general,
    models,
    details,
    picks,
    issues: issues.get(n.id) ?? [],
  };
}

const LEVEL = { error: 0, warning: 1, info: 2 } as const;

/**
 * Messages written for another app's screens ("click the + on mobile"). Each one repeats a
 * rule the engine already reports in its own words, so it is dropped.
 */
const OTHER_APP_HINTS = [/Forces selector/i, /sidebar panel/i];

/** Upstream categories that aren't army choices: printout references and app settings. */
export const REFERENCE = 'Reference';
export const CONFIGURATION = 'Configuration';
/** Configuration entries that only change another app's display. */
export const DISPLAY_ONLY = [/^Hide /i];

export function buildView(evaluation: Evaluation, index: RosterIndex): ListView {
  const { ev } = evaluation;
  const top = ev.root.forces[0] as ForceNode;
  const shown = new Set<string>();
  for (const s of top.selections) shown.add(s.id);
  for (const f of top.forces) {
    shown.add(f.id);
    for (const s of f.selections) shown.add(s.id);
  }

  const issues: PlacedIssue[] = evaluation.issues
    .filter((i) => !OTHER_APP_HINTS.some((re) => re.test(i.text)))
    .sort((a, b) => LEVEL[a.level] - LEVEL[b.level])
    .map((i) => {
      const row = rowOf(ev, i.nodeId);
      return row && shown.has(row) ? { ...i, row } : { ...i };
    });
  const byRow = new Map<string, PlacedIssue[]>();
  for (const i of issues) {
    if (!i.row) continue;
    const list = byRow.get(i.row) ?? [];
    list.push(i);
    byRow.set(i.row, list);
  }

  let regiments = 0;
  const forces: ForceView[] = top.forces.map((f) => {
    const kind = forceKind(index, f.data.entryId, f.state.name);
    const label =
      kind === 'regiment'
        ? `Regiment ${++regiments}`
        : kind === 'auxiliary'
          ? 'Auxiliary Units'
          : displayName(f.state.name);
    return {
      id: f.id,
      kind,
      label,
      points: ev.forceCost(f, POINTS),
      selections: f.selections.map((s) => selectionView(ev, s, byRow)),
      issues: byRow.get(f.id) ?? [],
    };
  });

  const addable = forceChoices(ev, top.id, catalogueFor(index)).map((c) => ({
    ...c,
    kind: forceKind(index, c.entryId, c.name),
  }));

  return {
    topId: top.id,
    catalogueId: top.catalogueId,
    points: evaluation.total(POINTS),
    limit: ev.root.data.costLimits[POINTS],
    armyOptions: top.selections.map((s) => selectionView(ev, s, byRow)),
    forces,
    addable,
    issues,
    errorCount: issues.filter((i) => i.level === 'error').length,
  };
}
