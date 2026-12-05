/**
 * A saved list -> the plain snapshot a game keeps (`ListSnapshot`). Runs the engine once, when
 * the game starts.
 */
import type { RosterIndex } from '@aos/aos-data/schema';
import type { Evaluation, SelNode } from '@aos/roster';
import type { BuilderArmy, SavedList, UnitIndex } from '../builder/types';
import { buildView } from '../builder/view';
import type { ListSnapshot, PickIds, SnapshotUnit } from './types';

const isUnit = (n: SelNode) => 'type' in n.def.entry && n.def.entry.type === 'unit';
const isModel = (n: SelNode) => 'type' in n.def.entry && n.def.entry.type === 'model';

const idsOf = (n: SelNode): PickIds => [...new Set([n.data.entryId, n.def.entry.id])];

/** Every visible pick under a selection (not its models' weapons, which are on the warscroll). */
function picksUnder(n: SelNode, out: PickIds[] = []): PickIds[] {
  for (const c of n.selections) {
    if (c.state.hidden || isModel(c)) continue;
    out.push(idsOf(c));
    picksUnder(c, out);
  }
  return out;
}

export function snapshotList(
  saved: Pick<SavedList, 'id' | 'roster'>,
  evaluation: Evaluation,
  index: RosterIndex,
  army: BuilderArmy,
  unitIndex: UnitIndex,
  battlePackName: string,
): ListSnapshot {
  const { ev } = evaluation;
  const view = buildView(evaluation, index);
  const top = ev.root.forces[0]!;
  const units: SnapshotUnit[] = [];
  const picks: PickIds[] = [];
  const label = new Map(view.forces.map((f) => [f.id, f.label]));
  const general = new Set(
    [...view.armyOptions, ...view.forces.flatMap((f) => f.selections)]
      .filter((s) => s.general)
      .map((s) => s.id),
  );
  const models = new Map(
    view.forces.flatMap((f) => f.selections).map((s) => [s.id, s.models] as const),
  );

  const addUnit = (n: SelNode, force: string) => {
    const entryId = n.def.entry.id;
    units.push({
      id: n.id,
      entryId,
      name: n.state.name,
      armySlug: unitIndex.armies[entryId],
      models: models.get(n.id) || 1,
      general: general.has(n.id),
      force,
      picks: picksUnder(n),
    });
  };

  for (const s of top.selections) {
    if (s.state.hidden) continue;
    if (isUnit(s)) addUnit(s, 'Army');
    else {
      picks.push(idsOf(s));
      picksUnder(s, picks);
    }
  }
  const renown: string[] = [];
  for (const f of top.forces) {
    if (index.regimentOfRenownForces.includes(f.data.entryId)) renown.push(f.data.entryId);
    for (const s of f.selections) if (!s.state.hidden) addUnit(s, label.get(f.id) ?? '');
  }

  return {
    listId: saved.id,
    name: saved.roster.name,
    armyId: army.id,
    armySlug: army.slug,
    parentSlug: army.parent,
    armyName: army.name,
    battlePackId: top.data.entryId,
    battlePackName,
    points: view.points,
    picks,
    renown,
    units,
  };
}

/** Army files a game needs: the army, its parent faction, and every unit's warscroll file. */
export function armySlugsFor(list: ListSnapshot): string[] {
  return [
    ...new Set([
      list.armySlug,
      ...(list.parentSlug ? [list.parentSlug] : []),
      ...list.units.flatMap((u) => (u.armySlug ? [u.armySlug] : [])),
    ]),
  ];
}
