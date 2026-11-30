export * from './model.ts';
export { Catalog, type DefNode, type ForceDef } from './catalog.ts';
export {
  Evaluator,
  type ForceNode,
  type SelNode,
  type RosterNode,
  type NodeState,
} from './engine.ts';
export {
  Checker,
  choices,
  displayName,
  forceChoices,
  isFixed,
  type Choice,
  type ForceChoice,
  type Issue,
} from './check.ts';
export * from './edit.ts';

import type { Catalog } from './catalog.ts';
import { Checker, type Issue } from './check.ts';
import { Evaluator } from './engine.ts';
import type { Roster } from './model.ts';

export interface Evaluation {
  ev: Evaluator;
  issues: Issue[];
  errors: Issue[];
  /** Roster total for a cost type. */
  total: (costTypeId: string) => number;
}

/** Evaluate a roster: computed state for every node plus all issues. */
export function evaluate(cat: Catalog, roster: Roster): Evaluation {
  const ev = new Evaluator(cat, roster);
  const issues = new Checker(ev).run();
  return {
    ev,
    issues,
    errors: issues.filter((i) => i.level === 'error'),
    total: (t) => ev.rosterCost(t),
  };
}
