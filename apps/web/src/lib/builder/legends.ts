import { addSelection, choices, evaluate, type Catalog, type Roster } from '@aos/roster';

/**
 * Tick the army's "Allow Legends" option: Legends units only show up once it is. Returns the
 * same roster when there is no such option or it's already ticked.
 */
export function tickAllowLegends(cat: Catalog, roster: Roster): Roster {
  const { ev } = evaluate(cat, roster);
  const top = ev.root.forces[0];
  if (!top) return roster;
  const c = choices(ev, top.id).find(
    (x) =>
      /allow legends/i.test(x.name) && !top.selections.some((s) => s.data.entryId === x.entryId),
  );
  return c ? addSelection(cat, roster, top.id, c.entryId).roster : roster;
}
