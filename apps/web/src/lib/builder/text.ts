import type { ListView, SelectionView } from './view';

function line(s: SelectionView, indent: string): string {
  const extras = [s.general ? 'General' : '', ...s.details].filter(Boolean);
  const models = s.isUnit && s.models > 1 ? ` (${s.models})` : '';
  const pts = s.points ? ` [${s.points}]` : '';
  return `${indent}${s.name}${models}${pts}${extras.length ? `: ${extras.join(', ')}` : ''}`;
}

/** A plain-text list for sharing (chat, forums, tournament submissions). */
export function listToText(
  view: ListView,
  o: { name: string; armyName: string; battlePack: string },
): string {
  const out: string[] = [];
  const limit = view.limit ? `/${view.limit}` : '';
  out.push(`${o.name}`);
  out.push(`${o.armyName} · ${o.battlePack} · ${view.points}${limit} pts`);
  out.push('');
  for (const s of view.armyOptions) {
    out.push(s.details.length ? `${s.name}: ${s.details.join(', ')}` : line(s, ''));
  }
  for (const f of view.forces) {
    out.push('');
    out.push(`${f.label} [${f.points}]`);
    for (const s of f.selections) out.push(line(s, '  '));
  }
  if (view.errorCount) {
    out.push('');
    out.push(`(${view.errorCount} unresolved problem${view.errorCount === 1 ? '' : 's'})`);
  }
  return out.join('\n');
}
