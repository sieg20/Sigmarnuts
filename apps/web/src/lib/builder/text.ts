/**
 * Plain-text lists in the layout the official Age of Sigmar app exports (and most list tools
 * and tournament organisers read):
 *
 *   My list 1990/2000 pts
 *
 *   Skaven
 *   Kill-pack
 *   General's Handbook 2026-27
 *   Drops: 3
 *   Spell Lore - Lore of Ruin
 *   Battle Tactic Cards: Smokescreen, Siege of Ashes
 *
 *   General's Regiment
 *   • Grey Seer (110)
 *       • General
 *       • Warpstone Charm
 *   • Clanrats (300)
 *       • Reinforced
 *
 *   Faction Terrain: Gnawhole
 *
 * `import.ts` reads it back.
 */
import { CONFIGURATION, REFERENCE, type ListView, type SelectionView } from './view';

export const BULLET = '•';
const SUB = `    ${BULLET} `;

/** "Spell Lore - X", "Battle Tactic Cards: A, B"... for the army-wide picks. */
function armyOptionLines(view: ListView) {
  let formation: string | undefined;
  const header: string[] = [];
  const terrain: string[] = [];
  for (const s of view.armyOptions) {
    if (s.category === REFERENCE || s.category === CONFIGURATION) continue;
    if (/terrain/i.test(s.category ?? '')) terrain.push(`Faction Terrain: ${s.name}`);
    else if (/^battle formation$/i.test(s.name)) formation = s.picks[0];
    else if (/lore$/i.test(s.name)) s.picks.forEach((p) => header.push(`${s.name} - ${p}`));
    else if (s.picks.length) header.push(`${s.name}: ${s.picks.join(', ')}`);
    // An empty slot (nothing picked yet) says nothing.
  }
  return { formation, header, terrain };
}

function unitLines(s: SelectionView, withPoints: boolean): string[] {
  const out = [`${BULLET} ${s.name}${withPoints ? ` (${s.points})` : ''}`];
  if (s.general) out.push(`${SUB}General`);
  for (const d of s.details) out.push(`${SUB}${d}`);
  return out;
}

/** Deployments: one per regiment (Regiments of Renown included) and per auxiliary unit. */
export function drops(view: ListView): number {
  return view.forces.reduce(
    (n, f) => n + (f.kind === 'auxiliary' ? f.selections.length : f.selections.length ? 1 : 0),
    0,
  );
}

/** A list as text, for sharing in chats and forums or sending to a tournament. */
export function listToText(
  view: ListView,
  o: { name: string; armyName: string; battlePack: string },
): string {
  const out: string[] = [];
  const limit = view.limit ? `/${view.limit}` : '';
  out.push(`${o.name} ${view.points}${limit} pts`, '', o.armyName);
  const { formation, header, terrain } = armyOptionLines(view);
  if (formation) out.push(formation);
  out.push(o.battlePack, `Drops: ${drops(view)}`, ...header);

  // The General's regiment comes first, then the others numbered from 1.
  const regiments = view.forces.filter((f) => f.kind === 'regiment');
  const general = regiments.find((f) => f.selections.some((s) => s.general));
  let n = 0;
  const ordered = [...(general ? [general] : []), ...view.forces.filter((f) => f !== general)];
  for (const f of ordered) {
    if (!f.selections.length && f.kind !== 'regiment') continue;
    out.push('');
    if (f.kind === 'regiment') out.push(f === general ? "General's Regiment" : `Regiment ${++n}`);
    else if (f.kind === 'auxiliary') out.push('Auxiliary Units');
    else if (f.kind === 'renown') out.push(`Regiment of Renown: ${f.label} (${f.points})`);
    else out.push(f.label);
    // Regiment of Renown units are paid for by the regiment.
    for (const s of f.selections) out.push(...unitLines(s, f.kind !== 'renown'));
  }

  if (terrain.length) out.push('', ...terrain);
  out.push('', 'Created with Realmforge');
  if (view.errorCount)
    out.push(`(${view.errorCount} unresolved problem${view.errorCount === 1 ? '' : 's'})`);
  return out.join('\n');
}
