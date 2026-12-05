/**
 * The universal core abilities (Normal Move, Run, Retreat, Shoot, Charge, Fight), commands and
 * magic abilities every army can use. They aren't in the upstream BattleScribe data, so they are
 * written here by hand, in our own words (see docs/DECISIONS.md): the numbers, timings and
 * restrictions follow the rules, the wording doesn't.
 *
 * Follows the Core Rules with the Commands and Magic rules of the General's Handbook 2026-27
 * (checked 2026-12-01). When a new handbook changes a command, update this file and SOURCE.
 */
import type { CoreAbilities, CoreAbility } from './schema.ts';
import { parseTiming } from './timing.ts';

export const SOURCE = "Core Rules, with the General's Handbook 2026-27 Commands and Magic rules";

/**
 * The season rules (fury level and rage dice) of the General's Handbook 2026-27 battle pack, by
 * its upstream id. Checked against the handbook on 2026-12-05.
 */
export const SEASON = {
  name: "General's Handbook 2026-27",
  battlePacks: ['0151-9c5b-2f1e-32d4'],
};

const kw = (k: string) => `**^^${k}^^**`;

interface Def {
  name: string;
  group: CoreAbility['group'];
  timing: string;
  color: string;
  kind?: CoreAbility['ability']['kind'];
  cost?: number;
  declare?: string;
  usedBy?: string;
  effect: string;
  keywords?: string[];
  note?: string;
}

const DEFS: Def[] = [
  // -- Core abilities ---------------------------------------------------------------------------
  {
    name: 'Normal Move',
    group: 'core',
    timing: 'Your Movement Phase',
    color: 'Gray',
    declare: 'Pick a friendly unit that is not in combat.',
    effect:
      'The unit moves up to its Move characteristic. No part of the move can take it into combat.',
    keywords: ['Core', 'Move'],
  },
  {
    name: 'Run',
    group: 'core',
    timing: 'Your Movement Phase',
    color: 'Gray',
    declare: 'Pick a friendly unit that is not in combat.',
    effect:
      'Roll a D6 (the run roll) and add it to the unit’s Move characteristic. The unit moves up to that total, and no part of the move can take it into combat.',
    keywords: ['Core', 'Move', 'Run'],
    note: 'A unit that ran can’t Shoot or Charge later in the same turn.',
  },
  {
    name: 'Retreat',
    group: 'core',
    timing: 'Your Movement Phase',
    color: 'Gray',
    declare: 'Pick a friendly unit that is in combat.',
    effect:
      'The unit suffers D3 mortal damage, then moves up to its Move characteristic. It can cross the combat ranges of enemy units but must finish the move outside all of them.',
    keywords: ['Core', 'Move', 'Retreat'],
    note: 'A unit that retreated can’t Shoot or Charge later in the same turn.',
  },
  {
    name: 'Shoot',
    group: 'core',
    timing: 'Your Shooting Phase',
    color: 'Blue',
    declare:
      'Pick a friendly unit that hasn’t used a Run or Retreat ability this turn, then pick one or more enemy units as targets.',
    effect: 'Make the unit’s shooting attacks against the targets.',
    keywords: ['Core', 'Attack', 'Shoot'],
  },
  {
    name: 'Charge',
    group: 'core',
    timing: 'Your Charge Phase',
    color: 'Orange',
    declare:
      'Pick a friendly unit that is not in combat and hasn’t used a Run or Retreat ability this turn, then roll 2D6 (the charge roll).',
    effect:
      'The unit moves up to the charge roll in inches. It can cross enemy combat ranges, and it must finish within ½" of an enemy unit it can see when the move ends. If it does, it has charged.',
    keywords: ['Core', 'Move', 'Charge'],
  },
  {
    name: 'Fight',
    group: 'core',
    timing: 'Any Combat Phase',
    color: 'Red',
    declare:
      'Pick a friendly unit that is in combat or charged this turn. It can first pile in (below). Then, if it is in combat, pick one or more enemy units as targets.',
    effect:
      'Make the unit’s combat attacks against the targets.\n• Pile in, when in combat: pick an enemy unit it is in combat with. Each model moves up to 3", may cross enemy combat ranges, and must end no further from that unit; afterwards the unit must still be in combat with every unit it was in combat with before.\n• Pile in, when not in combat: each model moves up to 3" in any direction and may end in combat.',
    keywords: ['Core', 'Attack', 'Fight'],
  },

  // -- Commands ---------------------------------------------------------------------------------
  {
    name: 'Rally',
    group: 'command',
    timing: 'Any Hero Phase',
    color: 'Yellow',
    cost: 1,
    declare: 'Pick a friendly unit that is not in combat.',
    effect:
      'Roll six dice; every 4+ is a rally point. Spend them in any mix:\n• 1 point: Heal (1) the unit.\n• Points equal to the unit’s Health characteristic: return 1 slain model to the unit.\nUnspent points are lost.',
  },
  {
    name: 'Magical Intervention',
    group: 'command',
    timing: 'Enemy Hero Phase',
    color: 'Yellow',
    cost: 1,
    declare: `Pick a friendly ${kw('Wizard')} or ${kw('Priest')}.`,
    effect:
      'It can use a Spell, Prayer or Banish ability as if it were your hero phase. Casting or chanting rolls for that ability get −1.',
  },
  {
    name: 'Redeploy',
    group: 'command',
    timing: 'Enemy Movement Phase',
    color: 'Gray',
    cost: 1,
    declare: 'Pick a friendly unit that is not in combat.',
    effect:
      'Each model in the unit can move up to D6". The move can’t cross or end within an enemy unit’s combat range.',
    keywords: ['Move', 'Run'],
    note: 'It counts as a Run ability, so the unit can’t use Covering Fire or charge later that turn.',
  },
  {
    name: 'At the Double',
    group: 'command',
    timing: 'Reaction: You declared a Run ability',
    color: 'Gray',
    cost: 1,
    usedBy: 'The unit using that Run ability.',
    effect: 'Don’t make the run roll: the unit moves up to its Move characteristic + 6" instead.',
  },
  {
    name: 'Covering Fire',
    group: 'command',
    timing: 'Enemy Shooting Phase',
    color: 'Blue',
    cost: 1,
    declare:
      'Pick a friendly unit that is not in combat and hasn’t used a Run ability this turn. Its target must be the closest enemy unit that it could pick as a target for shooting attacks; manifestations and faction terrain can’t be picked.',
    effect: 'Make the unit’s shooting attacks against the target, with −1 to the hit rolls.',
    keywords: ['Shoot', 'Attack'],
  },
  {
    name: 'Counter-charge',
    group: 'command',
    timing: 'Enemy Charge Phase',
    color: 'Orange',
    cost: 2,
    declare: 'Pick a friendly unit that is not in combat.',
    effect: 'The unit can use a Charge ability as if it were your charge phase.',
  },
  {
    name: 'Forward to Victory',
    group: 'command',
    timing: 'Reaction: You declared a Charge ability',
    color: 'Orange',
    cost: 1,
    usedBy: 'The unit using that Charge ability.',
    effect: 'You can re-roll the charge roll.',
  },
  {
    name: 'All-out Attack',
    group: 'command',
    timing: 'Reaction: You declared an Attack ability',
    color: 'Red',
    cost: 1,
    usedBy: 'The unit using that Attack ability.',
    effect:
      'Add 1 to hit rolls for the attacks made with that ability (Companion weapons included). For the rest of the turn, the unit gets −1 to its save rolls.',
  },
  {
    name: 'All-out Defence',
    group: 'command',
    timing: 'Reaction: Opponent declared an Attack ability',
    color: 'Green',
    cost: 1,
    usedBy: 'A unit targeted by that Attack ability.',
    effect: 'Add 1 to the unit’s save rolls until that Attack ability has been resolved.',
  },
  {
    name: 'Power Through',
    group: 'command',
    timing: 'End of Any Turn',
    color: 'Black',
    cost: 1,
    declare:
      'Pick a friendly unit that charged this turn. Its target must be an enemy unit in combat with it that has a lower Health characteristic than it.',
    effect:
      'Inflict D3 mortal damage on the target. Then the unit can move up to its Move characteristic. It may cross and finish within the combat ranges of enemy units it was in combat with when the move began, but not those of any other enemy unit, and it doesn’t have to finish in combat.',
    keywords: ['Move'],
  },

  // -- Season rules: fury and rage dice (General's Handbook 2026-27 battle pack) ---------------
  {
    name: 'Raising the Heat',
    group: 'season',
    timing: 'Once Per Battle (Army), Deployment Phase',
    color: 'Gray',
    effect: 'The attacker sets their **fury level** to 1. The defender sets theirs to 2.',
  },
  {
    name: 'Simmering Rage',
    group: 'season',
    timing: 'Once Per Turn (Army), Start of Battle Round',
    color: 'Gray',
    declare: 'You must use this ability.',
    effect: 'Gain **rage dice** equal to your current **fury level**.',
    note: 'Rage dice you haven’t spent are lost at the end of the battle round.',
  },
  {
    name: 'Eruption of Fury',
    group: 'season',
    timing: 'Once Per Turn (Army), End of Any Turn',
    color: 'Red',
    declare: 'Pick a friendly unit, then an enemy unit in combat with it as the target.',
    effect:
      'Choose one of the friendly unit’s melee weapons and spend up to 3 **rage dice**. Make 1 combat attack with that weapon against the target for each rage dice spent. These attacks can’t score critical hits. Instead, each unmodified hit roll of 6 also inflicts D3 mortal damage on every enemy unit in combat with the friendly unit, and makes your opponent increase their **fury level** by 1 (up to 7). For each unmodified hit roll of 1, the friendly unit suffers D3 mortal damage once the damage sequence is over; no ward rolls can be made against it.',
    keywords: ['Attack', 'Fight'],
    note: 'The rage dice are the attacks: the weapon’s Attacks characteristic doesn’t count, so 3 rage dice is exactly 3 attacks. Strike-first and Strike-last don’t affect it. Reactions to it can’t make a unit use a Fight ability outside the combat phase. Manifestations and faction terrain can’t use it, and can only be its target if they have a Move characteristic.',
  },
  {
    name: 'Activate Place of Power',
    group: 'season',
    timing: 'Once Per Turn (Army), Start of Any Turn',
    color: 'Black',
    declare: `Pick a friendly ${kw('Hero')} within 3" of any **Place of Power** to use this ability.`,
    effect: `Roll a dice. On a 1, that ${kw('Hero')} suffers D3 mortal damage. On a 2+, choose 1 effect:
• **Ignite Fury:** Gain 2 **rage dice**, then increase your **fury level** by 2 (up to 7).
• **Channel Wrath:** If that ${kw('Hero')} is a ${kw('Wizard')} or ${kw('Priest')}, add 1 to its casting or chanting rolls for the rest of the turn.
• **Dizzying Rage:** For the rest of the turn, if that ${kw('Hero')} is not a ${kw('Wizard')} or ${kw('Priest')}, it can use the ‘Unbind’ or ‘Banish Manifestation’ ability as if it had ${kw('Wizard (1)')}.`,
    keywords: ['Core'],
    note: 'The 2026-27 version, from the Terrain 2026-27 rules the battle pack uses. Places of Power are terrain features (a Realmgate, Cleansing Aqualith, Nexus Syphon…) agreed before the battle.',
  },
  {
    name: 'Fight Through the Pain',
    group: 'season',
    kind: 'passive',
    timing: 'Passive',
    color: 'Green',
    effect:
      'Before damage is allocated to a friendly unit, you can spend any number of **rage dice**, all at once. For each one, lower your **fury level** by 1 (not below 0) and roll a dice: on a 3+, remove 1 damage point from that unit’s damage pool.',
    note: 'Manifestations and faction terrain can’t benefit from it.',
  },

  // -- Magic and prayers ------------------------------------------------------------------------
  {
    name: 'Unbind',
    group: 'magic',
    timing: 'Reaction: Opponent declared a Spell ability',
    color: 'Yellow',
    usedBy: `A friendly ${kw('Wizard')} within 30" of the enemy ${kw('Wizard')} casting the spell.`,
    effect:
      'Roll 2D6 (the unbinding roll). If it beats the casting roll, the spell is unbound and has no effect. Only one unbinding attempt can be made against each casting roll.',
    keywords: ['Unbind'],
    note: 'Each Wizard can unbind as many times per phase as its power level.',
  },
  {
    name: 'Banish Manifestation',
    group: 'magic',
    timing: 'Your Hero Phase',
    color: 'Yellow',
    declare: `Pick a friendly ${kw('Wizard')} or ${kw('Priest')}, and a ${kw('Manifestation')} within 30" of it that wasn’t summoned this turn as the target. Roll 2D6 (the banishment roll), adding 1 for each enemy ${kw('Manifestation')} on the battlefield beyond the first.`,
    effect:
      'If the roll equals or beats the banishment value on the manifestation’s warscroll, it is banished and removed from play.',
    keywords: ['Banish'],
    note: 'Used instead of a spell or prayer (also through Magical Intervention). Each manifestation can be targeted once per turn.',
  },
  {
    name: 'Sacred Rites',
    group: 'magic',
    kind: 'prayer',
    timing: 'Your Hero Phase',
    color: 'Yellow',
    declare: `Pick a friendly ${kw('Priest')} and make a chanting roll of D6. On an unmodified 1 it loses 1 ritual point (not D3).`,
    effect:
      'Otherwise the Priest gains ritual points equal to the unmodified roll, and its ritual points are not reset.',
    keywords: ['Prayer', 'Unlimited'],
    note: 'Every Priest knows this prayer.',
  },
];

/** General rules the abilities above depend on, in our own words. */
const NOTES: CoreAbilities['notes'] = [
  {
    name: 'One core ability per phase',
    text: 'Each unit can use at most 1 **Core** ability in each phase.',
  },
  {
    name: 'Command points',
    text: 'At the start of each battle round, once the underdog is known, each player gets 4 command points, and the underdog gets 1 more. A player whose opponent has more auxiliary units also gets 1 extra each battle round. Unused points are lost at the end of the battle round.',
  },
  {
    name: 'Using commands',
    text: 'Pay the command point cost to use a command. Each unit can use only 1 command per phase, and each command can be used only once per phase by each army.',
  },
  {
    name: 'Casting spells',
    text: `Spells need a casting roll of 2D6 that equals or beats the casting value. Two or more unmodified 1s is a miscast: the spell fails, the ${kw('Wizard')} suffers D3 mortal damage and can’t cast again that phase. A ${kw('Wizard')}’s power level is how many spells it can use each phase. Only one friendly ${kw('Wizard')} can cast a given spell each turn, unless it is **Unlimited**.`,
  },
  {
    name: 'Chanting prayers',
    text: `Prayers use a chanting roll of D6. An unmodified 1 fails and the ${kw('Priest')} loses D3 ritual points. Otherwise choose: bank the roll as ritual points, or add the ${kw('Priest')}’s ritual points to the roll; if the total equals or beats the chanting value the prayer is answered and its ritual points reset to 0. A ${kw('Priest')}’s power level is how many prayers it can use each phase, and only one friendly ${kw('Priest')} can chant a given prayer each turn unless it is **Unlimited**.`,
  },
  {
    name: 'Fury level',
    group: 'season',
    text: 'Each player has a fury level from 0 to 7. It is set during deployment by **Raising the Heat** (attacker 1, defender 2), goes up when your opponent rolls 6s to hit with **Eruption of Fury** or an ability says so, and goes down when you **Fight Through the Pain**. Many faction abilities get stronger the higher it is.',
  },
  {
    name: 'Rage dice',
    group: 'season',
    text: 'At the start of each battle round you gain rage dice equal to your **fury level** (**Simmering Rage**). Spend them on **Eruption of Fury**, **Fight Through the Pain** or faction abilities that ask for them. Rage dice you haven’t spent are lost at the end of the battle round.',
  },
  {
    name: 'Spending rage dice in faction abilities',
    group: 'season',
    text: 'Most faction abilities that spend rage dice add: if your opponent’s **fury level** is lower than yours, they must increase it by 1 (up to 7).',
  },
];

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-');

export function coreAbilities(): CoreAbilities {
  return {
    source: SOURCE,
    notes: NOTES,
    season: SEASON,
    abilities: DEFS.map((d) => ({
      group: d.group,
      note: d.note,
      ability: {
        id: `core:${slug(d.name)}`,
        name: d.name,
        kind: d.kind ?? (d.cost !== undefined ? 'command' : 'activated'),
        profileType:
          d.cost !== undefined ? 'Command' : d.group === 'season' ? 'Season rule' : 'Core ability',
        color: d.color,
        timing: parseTiming(d.timing),
        declare: d.declare,
        usedBy: d.usedBy,
        effect: d.effect,
        keywords: d.keywords ?? [],
        cost: d.cost !== undefined ? String(d.cost) : undefined,
        extra: {},
      },
    })),
  };
}
