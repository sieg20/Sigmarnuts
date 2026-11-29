import type { Phase, Timing } from './schema.ts';

const PHASES: [RegExp, Phase][] = [
  [/deployment phase/i, 'deployment'],
  [/start of (the )?(first )?battle round/i, 'startOfBattleRound'],
  [/start of (your|the enemy's|enemy|any|the) turn/i, 'startOfTurn'],
  [/end of (your|the enemy's|enemy|any|the) turn/i, 'endOfTurn'],
  [/end of (the )?(final |last )?battle round/i, 'endOfTurn'],
  [/hero phase/i, 'hero'],
  [/movement phase/i, 'movement'],
  [/shooting phase/i, 'shooting'],
  [/charge phase/i, 'charge'],
  [/combat phase/i, 'combat'],
];

const FREQUENCIES: [RegExp, NonNullable<Timing['frequency']>][] = [
  [/once per battle round/i, 'oncePerBattleRound'],
  [/once per battle/i, 'oncePerBattle'],
  [/once per turn/i, 'oncePerTurn'],
  [/once per phase/i, 'oncePerPhase'],
];

/**
 * Parse an ability "Timing" line, e.g.
 *   "Once Per Turn (Army), Any Combat Phase"
 *   "Reaction: You declared a **^^Fight^^** ability for this unit"
 *   "End of Your Turn"
 */
export function parseTiming(raw: string): Timing {
  const timing: Timing = { raw, army: false };
  let rest = raw.replace(/\s+/g, ' ').trim();

  const reaction = /reaction:\s*(.*)$/is.exec(rest);
  if (reaction) {
    timing.reaction = reaction[1]!.trim();
    rest = rest.slice(0, reaction.index);
  } else if (
    /^(you|an enemy|a friendly|the enemy)\b.*\b(declared|used|picked|made)\b/i.test(rest)
  ) {
    // A few upstream entries omit the "Reaction:" prefix.
    timing.reaction = rest;
    return timing;
  }

  for (const [re, f] of FREQUENCIES) {
    if (re.test(rest)) {
      timing.frequency = f;
      break;
    }
  }
  timing.army = /\(army\)/i.test(rest);

  for (const [re, phase] of PHASES) {
    if (re.test(rest)) {
      timing.phase = phase;
      break;
    }
  }

  if (/\byour\b/i.test(rest)) timing.player = 'you';
  else if (/\benemy\b|enemy's/i.test(rest)) timing.player = 'enemy';
  else if (/\bany\b/i.test(rest)) timing.player = 'any';

  return timing;
}
