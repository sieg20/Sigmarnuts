import type { Profile } from '@aos/bsdata';
import type { Ability, AbilityKind } from '../schema.ts';
import { parseTiming } from '../timing.ts';

const KIND_BY_PROFILE_TYPE: Record<string, AbilityKind> = {
  'Ability (Passive)': 'passive',
  'Ability (Activated)': 'activated',
  'Ability (Spell)': 'spell',
  'Ability (Prayer)': 'prayer',
  'Ability (Command)': 'command',
};

/** Characteristics mapped to dedicated Ability fields; anything else lands in `extra`. */
const KNOWN = new Set([
  'Timing',
  'Declare',
  'Effect',
  'Keywords',
  'Casting Value',
  'Chanting Value',
  'Cost',
  'Used By',
]);

export function isAbilityProfile(p: Profile): boolean {
  return p.typeName.startsWith('Ability');
}

function splitKeywords(s: string): string[] {
  return s
    .replace(/\*\*|\^\^/g, '')
    .split(/,\s*/)
    .map((k) => k.trim())
    .filter(Boolean);
}

export function toAbility(p: Profile): Ability {
  const ch = new Map(p.characteristics.map((c) => [c.name, c.value]));
  const attr = new Map(p.attributes.map((a) => [a.name, a.value]));
  const opt = (v: string | undefined) => (v ? v : undefined);

  const extra: Record<string, string> = {};
  for (const c of p.characteristics) if (!KNOWN.has(c.name) && c.value) extra[c.name] = c.value;

  const timingRaw = opt(ch.get('Timing'));
  return {
    id: p.id,
    name: p.name,
    kind: KIND_BY_PROFILE_TYPE[p.typeName] ?? 'other',
    profileType: p.typeName,
    color: opt(attr.get('Color')),
    category: opt(attr.get('Type')),
    timing: timingRaw ? parseTiming(timingRaw) : undefined,
    declare: opt(ch.get('Declare')),
    effect: ch.get('Effect') ?? '',
    keywords: splitKeywords(ch.get('Keywords') ?? ''),
    castingValue: opt(ch.get('Casting Value')),
    chantingValue: opt(ch.get('Chanting Value')),
    cost: opt(ch.get('Cost')),
    usedBy: opt(ch.get('Used By')),
    extra,
  };
}
