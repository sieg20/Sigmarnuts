/**
 * Getting a list into a game: your own (from My lists) or your opponent's (from a share link,
 * pasted text or one of your lists). Browser only: loads the army's catalogue and runs the engine
 * once, then keeps the plain snapshot.
 */
import { evaluate, newId, type Roster } from '@aos/roster';
import { loadCatalog } from '../builder/catalog';
import { loadUnitIndex } from '../builder/details';
import { buildRoster, parseList, resolveArmy } from '../builder/import';
import { armyOf, battlePackOf } from '../builder/saved';
import { codeFromLink, decodeRoster, encodeRoster } from '../builder/share';
import type { BuilderArmy, BuilderContext } from '../builder/types';
import { snapshotList } from './snapshot';
import type { ListSnapshot } from './types';

/** The game's copy of a list (with its share code, to show it as a QR code later). */
export async function snapshotRoster(
  ctx: BuilderContext,
  roster: Roster,
  listId = roster.id,
): Promise<ListSnapshot> {
  const army = armyOf(ctx, roster);
  if (!army) throw new Error("This list's army isn't in this version of the app.");
  const [cat, units, shareCode] = await Promise.all([
    loadCatalog(ctx, army.id),
    loadUnitIndex(ctx.dataVersion),
    encodeRoster(roster),
  ]);
  return {
    ...snapshotList(
      { id: listId, roster },
      evaluate(cat, roster),
      ctx.index,
      army,
      units,
      battlePackOf(ctx, roster)?.name ?? '',
    ),
    shareCode,
  };
}

/** A share code -> the game's copy of that list. */
export const snapshotCode = async (ctx: BuilderContext, code: string) =>
  snapshotRoster(ctx, await decodeRoster(code));

/** What pasted text holds: a share link, a list written out as text, or nothing usable yet. */
export type Pasted =
  | { kind: 'empty' }
  | { kind: 'link'; code: string }
  | { kind: 'text'; army?: BuilderArmy; battlePackId?: string; units: number };

export function readPasted(ctx: BuilderContext, text: string): Pasted {
  if (!text.trim()) return { kind: 'empty' };
  const code = codeFromLink(text);
  if (code) return { kind: 'link', code };
  const parsed = parseList(text);
  const found = resolveArmy(parsed, ctx.armies, ctx.index);
  return {
    kind: 'text',
    ...found,
    units: parsed.sections.reduce((n, s) => n + s.units.length, 0),
  };
}

/**
 * A list pasted as text (the official app's export, or ours) -> the game's copy. `armyId` and
 * `packId` override what the text names. Returns the lines that didn't match, to show them.
 */
export async function snapshotText(
  ctx: BuilderContext,
  text: string,
  armyId?: string,
  packId?: string,
): Promise<{ list: ListSnapshot; unmatched: string[] }> {
  const parsed = parseList(text);
  const found = resolveArmy(parsed, ctx.armies, ctx.index);
  const army = ctx.armies.find((a) => a.id === (armyId || found.army?.id));
  if (!army) throw new Error('Choose the army this list is for.');
  const cat = await loadCatalog(ctx, army.id);
  const res = buildRoster(cat, ctx.index, parsed, {
    catalogueId: army.id,
    armyName: army.name,
    forceEntryId: packId || found.battlePackId || ctx.index.battlePacks.at(-1)?.id || '',
  });
  const list = await snapshotRoster(ctx, res.roster, newId());
  if (!list.units.length)
    throw new Error(
      `None of its units were found in ${army.name}. Is that the right army? Not found: ${res.unmatched.join(', ')}.`,
    );
  return { list, unmatched: res.unmatched };
}
