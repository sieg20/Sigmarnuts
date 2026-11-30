import type { Roster } from '@aos/roster';
import { POINTS, type BuilderContext, type SavedList } from './types';
import type { ListView } from './view';

export function armyOf(ctx: BuilderContext, roster: Roster) {
  return ctx.armies.find((a) => a.id === roster.forces[0]?.catalogueId);
}

export function battlePackOf(ctx: BuilderContext, roster: Roster) {
  return ctx.index.battlePacks.find((b) => b.id === roster.forces[0]?.entryId);
}

/** The saved record for a roster (summary recomputed). */
export function toSaved(
  ctx: BuilderContext,
  roster: Roster,
  view: ListView,
  previous?: SavedList,
): SavedList {
  const now = Date.now();
  return {
    id: roster.id,
    roster,
    createdAt: previous?.createdAt ?? now,
    updatedAt: now,
    summary: {
      armyName: armyOf(ctx, roster)?.name ?? 'Unknown army',
      battlePack: battlePackOf(ctx, roster)?.name ?? 'Unknown battle pack',
      points: view.points,
      limit: roster.costLimits[POINTS] ?? 0,
      errors: view.errorCount,
    },
  };
}
