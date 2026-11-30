import type { Ability, Phase, Unit } from '@aos/aos-data/schema';

/** Upstream stores rend as a positive number ("1" means -1). */
export function formatRend(rend: string): string {
  if (!rend || rend === '-' || rend === '0') return '-';
  return /^\d/.test(rend) ? `-${rend}` : rend;
}

export const PHASE_LABEL: Record<Phase, string> = {
  deployment: 'Deployment',
  startOfBattleRound: 'Start of Battle Round',
  startOfTurn: 'Start of Turn',
  hero: 'Hero Phase',
  movement: 'Movement Phase',
  shooting: 'Shooting Phase',
  charge: 'Charge Phase',
  combat: 'Combat Phase',
  endOfTurn: 'End of Turn',
};

const COLORS = ['green', 'red', 'orange', 'purple', 'yellow', 'black', 'blue', 'gray'] as const;
export type AbilityTone = (typeof COLORS)[number];

/** Normalise the upstream card colour ("Grey"/"Gray", stray values) to a tone. */
export function abilityTone(a: Ability): AbilityTone {
  const c = (a.color ?? '').toLowerCase().replace('grey', 'gray');
  if ((COLORS as readonly string[]).includes(c)) return c as AbilityTone;
  if (a.kind === 'passive') return 'green';
  if (a.kind === 'spell' || a.kind === 'prayer') return 'yellow';
  return 'gray';
}

/** Header line for an ability card, e.g. "Once Per Battle, Your Charge Phase" or "Passive". */
export function abilityHeader(a: Ability): string {
  if (a.timing) return a.timing.raw.replace(/\*\*|\^\^/g, '');
  return a.kind === 'passive' ? 'Passive' : '';
}

/** Display order for unit roles on faction pages. */
export const ROLE_ORDER = [
  'HERO',
  'INFANTRY',
  'CAVALRY',
  'BEAST',
  'MONSTER',
  'WAR MACHINE',
  'FACTION TERRAIN',
  'MANIFESTATION',
];

export function groupByRole(units: Unit[]): [string, Unit[]][] {
  const groups = new Map<string, Unit[]>();
  for (const u of units) {
    const role = ROLE_ORDER.includes(u.role) ? u.role : 'OTHER';
    groups.set(role, [...(groups.get(role) ?? []), u]);
  }
  const order = [...ROLE_ORDER, 'OTHER'];
  return [...groups.entries()]
    .sort(([a], [b]) => order.indexOf(a) - order.indexOf(b))
    .map(([role, list]) => [role, [...list].sort((x, y) => x.name.localeCompare(y.name))]);
}

export function titleCase(s: string): string {
  return s.toLowerCase().replace(/(^|[\s(-])(\p{L})/gu, (_, p, c: string) => p + c.toUpperCase());
}

export function formatRegimentOption(o: Unit['regimentOptions'][number]): string {
  const name = o.kind === 'keyword' && o.name === o.name.toUpperCase() ? titleCase(o.name) : o.name;
  return `${o.max === undefined ? 'Any' : `0-${o.max}`} ${name}`;
}
