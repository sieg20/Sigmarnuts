/**
 * Every ability a list can use in a game, grouped the way the battle view shows them (core
 * rules, battle traits, picks, each unit with its enhancements, manifestations), with when each
 * one is shown and how often it can be used.
 */
import type {
  Ability,
  Army,
  BattleTacticCard,
  Core,
  Option,
  Phase,
  RegimentOfRenown,
  Unit,
} from '@aos/aos-data/schema';
import type { ListSnapshot, PickIds } from './types';

export type Limit = 'oncePerPhase' | 'oncePerTurn' | 'oncePerBattleRound' | 'oncePerBattle';

/** In which phase, and in whose turn ("any": either player's, or no turn yet). */
export interface Slot {
  phase: Phase;
  player: 'you' | 'enemy' | 'any';
}

export interface PlayAbility {
  /** Unique in the game: section id + ability id. */
  key: string;
  /** What a use is recorded under: shared by every copy of an army-wide ability. */
  usageKey: string;
  ability: Ability;
  sectionId: string;
  /** The enhancement / option it comes from when that isn't the section itself. */
  from?: string;
  /** Phases it shows in. Empty: only in the Reactions or Passives list. */
  slots: Slot[];
  reaction: boolean;
  passive: boolean;
  limit?: Limit;
  /** Command point cost. */
  cost?: number;
  /** Rage dice it spends (General's Handbook 2026-27 battle pack only). */
  rage?: RageUse;
  /** Season rules the game screen handles itself. */
  special?: 'heat' | 'simmer' | 'pain' | 'place';
  /**
   * The friendly unit it needs, from its Declare (or Used By): any one of these keyword sets
   * ("a friendly WIZARD or PRIEST" -> [["WIZARD"], ["PRIEST"]]). Absent: anyone can use it.
   */
  needs?: string[][];
}

/** How many rage dice an ability spends, and what spending them does to fury levels. */
export interface RageUse {
  min: number;
  /** Infinity: any number. */
  max: number;
  /** "If your opponent's fury level is lower than yours, they must increase it by 1." */
  bump: boolean;
}

const SPEND = /\b(you can )?spend (?:up to (\d+)|(any number of)|(\d+)) rage dice( for each)?/i;

/**
 * The rage dice an ability spends as part of using it, from its effect: "Spend 1 rage dice."
 * (1), "You can spend 1 rage dice. If you do:" (0 or 1), "spend up to 3" (1 to 3), "Spend any
 * number" / "1 rage dice for each target" (1 or more). Not: "if you spend rage dice as part of
 * the 'Fight Through the Pain' ability", or rage dice the opponent spends.
 */
export function rageUseOf(a: Ability): RageUse | undefined {
  const text = plain(a.effect ?? '');
  const m = SPEND.exec(text);
  if (!m) return undefined;
  const before = text.slice(0, m.index);
  if (/\b(if(?: you)?|opponent(?: must| cannot| would)?|they must)\s*$/i.test(before))
    return undefined;
  const optional = !!m[1];
  const any = !!m[3] || !!m[5];
  const max = any ? Infinity : Number(m[2] ?? m[4]);
  return {
    min: optional ? 0 : Math.min(1, max),
    max,
    bump: /if your opponent's fury level is lower than yours/i.test(text),
  };
}

export type SectionKind = 'core' | 'army' | 'unit' | 'manifestation';

export interface PlaySection {
  id: string;
  kind: SectionKind;
  title: string;
  subtitle?: string;
  /** The unit (selection id) for unit and manifestation sections. */
  unitId?: string;
  /** The warscroll of a unit or manifestation section, and its page in the rules browser. */
  warscroll?: Unit;
  href?: string;
  abilities: PlayAbility[];
}

export interface PlayIndex {
  sections: PlaySection[];
  /** By `key`. */
  abilities: Map<string, PlayAbility>;
  tactics: BattleTacticCard[];
  /** Manifestations the army can summon (their sections' ids double as unit ids). */
  manifestations: string[];
  /** Units whose warscroll wasn't found. */
  missing: string[];
  /** Keywords of each unit and manifestation, by unit id (the section's `unitId`). */
  keywords: Map<string, Set<string>>;
  /** The battle pack has fury levels and rage dice. */
  fury: boolean;
}

// ---------------------------------------------------------------------------------------------
// When an ability is shown

const plain = (s: string) => s.replace(/\*\*|\^\^/g, '');

/** Phases a reaction's trigger happens in, from the abilities it names. */
const TRIGGERS: [RegExp, Phase[]][] = [
  [/\bfight\b/i, ['combat']],
  [/\bcounter-charge\b/i, ['charge']],
  [/\bcharge\b/i, ['charge']],
  [/\b(shoot|covering fire)\b/i, ['shooting']],
  [/\b(spell|prayer)\b/i, ['hero']],
  [/\b(move|run|retreat|redeploy)\b/i, ['movement']],
  [/\battack ability\b/i, ['shooting', 'combat']],
];

/** Commands used in the enemy's turn: a reaction to declaring one happens then. */
const ENEMY_TURN_COMMANDS = /counter-charge|redeploy|covering fire|magical intervention/i;

export function reactionSlots(trigger: string): Slot[] {
  const t = plain(trigger);
  const hit = TRIGGERS.find(([re]) => re.test(t));
  if (!hit) return [];
  const opponent = /\b(opponent|enemy combat phase)\b/i.test(t) || ENEMY_TURN_COMMANDS.test(t);
  const yours = /^\s*you\b/i.test(t) && !opponent;
  return hit[1].map((phase) => ({
    phase,
    // Combat happens in both players' turns.
    player: phase === 'combat' ? 'any' : opponent ? 'enemy' : yours ? 'you' : 'any',
  }));
}

/** Phases where it isn't anyone's turn yet. */
const NO_TURN: Phase[] = ['deployment', 'startOfBattleRound'];

function slotsOf(a: Ability): { slots: Slot[]; reaction: boolean; passive: boolean } {
  const t = a.timing;
  if (!t || /^passive$/i.test(t.raw.trim())) return { slots: [], reaction: false, passive: true };
  if (t.reaction) return { slots: reactionSlots(t.reaction), reaction: true, passive: false };
  if (!t.phase) return { slots: [], reaction: false, passive: a.kind === 'passive' };
  const player = NO_TURN.includes(t.phase) ? 'any' : (t.player ?? 'any');
  return { slots: [{ phase: t.phase, player }], reaction: false, passive: false };
}

/** Is it shown in this phase? `mine`: whether it's your turn (null before the turns start). */
export function shownIn(p: PlayAbility, phase: Phase, mine: boolean | null): boolean {
  return p.slots.some(
    (s) =>
      s.phase === phase && (s.player === 'any' || mine === null || (s.player === 'you') === mine),
  );
}

const isCommand = (a: Ability) => a.kind === 'command' || !!a.cost;
const isUnlimited = (a: Ability) => a.keywords.some((k) => /^unlimited$/i.test(k));

/**
 * How often it can be used, and whether that's per army. Commands: each once per phase per army.
 * Spells and prayers: one caster per turn each, unless Unlimited.
 */
function limitOf(a: Ability): { limit?: Limit; army: boolean } {
  if (a.timing?.frequency) return { limit: a.timing.frequency, army: a.timing.army };
  if (isCommand(a)) return { limit: 'oncePerPhase', army: true };
  if ((a.kind === 'spell' || a.kind === 'prayer') && !isUnlimited(a))
    return { limit: 'oncePerTurn', army: true };
  return { army: false };
}

// ---------------------------------------------------------------------------------------------
// Who can use it

/** "WIZARD (1)" -> "WIZARD", "Ward (5+)" -> "WARD". */
const normKeyword = (k: string) =>
  k
    .replace(/\s*\([^)]*\)\s*$/, '')
    .trim()
    .toUpperCase();

const KEYWORD = /^(non-)?(?:\*\*)?\^\^([^^]+)\^\^(?:\*\*)?/i;

/**
 * The keywords the first "friendly <keywords>" in a rules text asks for: "Pick a friendly
 * **^^Wizard^^** or **^^Priest^^**" -> [["Wizard"], ["Priest"]]; "friendly **^^Hero^^**
 * **^^Infantry^^**" -> [["Hero", "Infantry"]]. "non-" keywords only narrow it, so they're left
 * out, and a choice that is only "non-" ones needs nothing. Null: it names no keyword.
 */
export function friendlyNeeds(text: string): string[][] | null {
  const at = text.search(/\bfriendly\s+(non-)?(\*\*)?\^\^/i);
  if (at < 0) return null;
  let rest = text.slice(at).replace(/^friendly\s+/i, '');
  const alts: string[][] = [[]];
  for (;;) {
    const m = KEYWORD.exec(rest);
    if (!m) break;
    if (!m[1]) alts.at(-1)!.push(m[2]!.trim());
    rest = rest.slice(m[0].length);
    const or = /^\s*(,\s*)?or\s+|^\s*,\s*/i.exec(rest);
    if (or && KEYWORD.test(rest.slice(or[0].length))) {
      alts.push([]);
      rest = rest.slice(or[0].length);
    } else if (/^\s+/.test(rest) && KEYWORD.test(rest.trimStart())) rest = rest.trimStart();
    else break;
  }
  return alts.some((a) => !a.length) ? null : alts;
}

/** Whether a phrase ("Ossiarch Bonereapers Wizard") is made of these keywords, in order. */
export function coveredBy(phrase: string, keywords: Set<string>): boolean {
  const words = phrase.toUpperCase().split(/\s+/).filter(Boolean);
  const ok = [true];
  for (let j = 1; j <= words.length; j++) {
    ok[j] = false;
    for (let i = 0; i < j && !ok[j]; i++) {
      if (!ok[i]) continue;
      const seg = words.slice(i, j).join(' ');
      // Plurals: "friendly **^^Skyvessels^^**".
      ok[j] = keywords.has(seg) || (seg.endsWith('S') && keywords.has(seg.slice(0, -1)));
    }
  }
  return ok[words.length]!;
}

/**
 * Can anyone in the army use it: is there a unit, among the ones `alive` says are on the
 * battlefield, with the keywords it needs.
 */
export function canUse(index: PlayIndex, p: PlayAbility, alive: (unitId: string) => boolean) {
  if (!p.needs) return true;
  for (const [id, kw] of index.keywords)
    if (alive(id) && p.needs.some((alt) => alt.every((phrase) => coveredBy(phrase, kw))))
      return true;
  return false;
}

/** The longest end of a phrase made of known keywords: "Drothkeepers Priest" -> "Priest". */
export function knownTail(phrase: string, keywords: Set<string>): string | null {
  const words = phrase.split(/\s+/).filter(Boolean);
  for (let i = 0; i < words.length; i++) {
    const tail = words.slice(i).join(' ');
    if (coveredBy(tail, keywords)) return tail;
  }
  return null;
}

function playAbility(a: Ability, sectionId: string, from?: string): PlayAbility {
  const { limit, army } = limitOf(a);
  const cost = a.cost ? Number.parseInt(a.cost, 10) : undefined;
  return {
    key: `${sectionId}:${a.id}`,
    usageKey: army ? `army:${a.id}` : `${sectionId}:${a.id}`,
    ability: a,
    sectionId,
    from,
    ...slotsOf(a),
    limit,
    cost: Number.isFinite(cost) ? cost : undefined,
  };
}

// ---------------------------------------------------------------------------------------------
// Building the index

const SPECIAL: Record<string, PlayAbility['special']> = {
  'core:raising-the-heat': 'heat',
  'core:simmering-rage': 'simmer',
  'core:fight-through-the-pain': 'pain',
  'core:activate-place-of-power': 'place',
};

export function buildPlayIndex(list: ListSnapshot, armies: Army[], core: Core): PlayIndex {
  const army = armies.find((a) => a.slug === list.armySlug);
  const family = armies.filter((a) => a.slug === list.armySlug || a.slug === list.parentSlug);

  // Options by id: the army's first, then its parent faction's, then the universal lores.
  const options = new Map<string, { option: Option; kind: string }>();
  const addOption = (o: Option, kind: string) =>
    !options.has(o.id) && options.set(o.id, { option: o, kind });
  for (const a of family) {
    for (const o of a.formations) addOption(o, 'Battle Formation');
    for (const o of a.spellLores) addOption(o, 'Spell Lore');
    for (const o of a.prayerLores) addOption(o, 'Prayer Lore');
    for (const o of a.manifestationLores) addOption(o, 'Manifestation Lore');
    for (const t of a.enhancements)
      for (const g of t.groups) for (const o of g.options) addOption(o, t.name);
  }
  for (const o of core.manifestationLores) addOption(o, 'Manifestation Lore');
  const findOption = (ids: PickIds) => ids.map((id) => options.get(id)).find(Boolean);

  const units = new Map<string, Unit>();
  const hrefs = new Map<string, string>();
  const addUnit = (u: Unit, href: string) => {
    if (units.has(u.id)) return;
    units.set(u.id, u);
    hrefs.set(u.id, href);
  };
  for (const a of armies) for (const u of a.units) addUnit(u, `/army/${a.slug}/unit/${u.slug}`);
  for (const u of [...core.units, ...core.manifestations]) addUnit(u, `/rules/unit/${u.slug}`);

  const sections: PlaySection[] = [];
  const section = (s: Omit<PlaySection, 'abilities'>, list: { a: Ability; from?: string }[]) => {
    if (!list.length) return;
    sections.push({ ...s, abilities: list.map((x) => playAbility(x.a, s.id, x.from)) });
  };

  section(
    { id: 'core', kind: 'core', title: 'Core rules', subtitle: 'Every army' },
    core.coreAbilities.abilities.filter((c) => c.group !== 'season').map((c) => ({ a: c.ability })),
  );
  const fury = core.coreAbilities.season.battlePacks.includes(list.battlePackId);
  if (fury)
    section(
      {
        id: 'season',
        kind: 'army',
        title: 'Fury and rage dice',
        subtitle: core.coreAbilities.season.name,
      },
      core.coreAbilities.abilities
        .filter((c) => c.group === 'season')
        .map((c) => ({ a: c.ability })),
    );
  section(
    { id: 'traits', kind: 'army', title: 'Battle traits', subtitle: list.armyName },
    (army?.battleTraits ?? []).map((a) => ({ a })),
  );

  // Army-wide picks: formation, lores, and the battle tactic cards.
  const tactics: BattleTacticCard[] = [];
  const summons: string[] = [];
  for (const ids of list.picks) {
    const card = core.battleTacticCards.find((c) => c.entryIds.some((e) => ids.includes(e)));
    if (card) {
      if (!tactics.includes(card)) tactics.push(card);
      continue;
    }
    const hit = findOption(ids);
    if (!hit || sections.some((s) => s.id === `option:${hit.option.id}`)) continue;
    section(
      { id: `option:${hit.option.id}`, kind: 'army', title: hit.option.name, subtitle: hit.kind },
      hit.option.abilities.map((a) => ({ a })),
    );
    summons.push(...hit.option.manifestations);
  }

  for (const id of list.renown) {
    const r: RegimentOfRenown | undefined = core.regimentsOfRenown.find((x) => x.id === id);
    if (r)
      section(
        { id: `renown:${r.id}`, kind: 'army', title: r.name, subtitle: 'Regiment of Renown' },
        r.abilities.map((a) => ({ a })),
      );
  }

  const missing: string[] = [];
  for (const u of list.units) {
    const w = units.get(u.entryId);
    if (!w) missing.push(u.name);
    const extra = u.picks.flatMap((ids) => {
      const hit = findOption(ids);
      return hit
        ? hit.option.abilities.map((a) => ({ a, from: `${hit.kind}: ${hit.option.name}` }))
        : [];
    });
    // Always a section, even with nothing to show, so the unit can be marked destroyed.
    const id = `unit:${u.id}`;
    sections.push({
      id,
      kind: 'unit',
      title: u.name,
      subtitle: [u.general ? 'General' : '', u.force].filter(Boolean).join(' · '),
      unitId: u.id,
      warscroll: w,
      href: w && hrefs.get(w.id),
      abilities: [
        ...(w?.abilities ?? []).map((a) => playAbility(a, id)),
        ...extra.map((x) => playAbility(x.a, id, x.from)),
      ],
    });
  }

  // Manifestations the picked lores can summon (army's own first, then universal ones).
  const manifestations: string[] = [];
  const summonable = new Map<string, Unit>();
  const byName = new Map<string, Unit>();
  for (const a of family) for (const u of a.units) if (!byName.has(u.name)) byName.set(u.name, u);
  for (const u of core.manifestations) if (!byName.has(u.name)) byName.set(u.name, u);
  for (const name of new Set(summons)) {
    const w = byName.get(name);
    if (!w) continue;
    const id = `manifestation:${w.id}`;
    manifestations.push(id);
    summonable.set(id, w);
    sections.push({
      id,
      kind: 'manifestation',
      title: w.name,
      subtitle: 'Manifestation',
      unitId: id,
      warscroll: w,
      href: hrefs.get(w.id),
      abilities: w.abilities.map((a) => playAbility(a, id)),
    });
  }

  // Keywords: each unit's warscroll keywords and name, plus any keyword an ability in the army
  // can give ("this unit has the **^^Pledged to Khorne^^** keyword"), since we can't tell who
  // will get it. An enhancement only gives it to its bearer (Glowy Lantern: "pick either the
  // **^^Wizard (1)^^** or **^^Priest (1)^^** keyword").
  const all = sections.flatMap((s) => s.abilities);
  // The army's own name counts too: a Lethis prayer needs a "Lethis Priest", but the Army of
  // Renown's priest warscroll doesn't carry LETHIS.
  const granted = new Set<string>(
    [list.armyName, ...list.armyName.split(' - ')].map((n) => n.trim().toUpperCase()),
  );
  const grantedTo = new Map<string, Set<string>>();
  for (const p of all) {
    const text = p.ability.effect ?? '';
    if (!/keyword/i.test(text)) continue;
    const bearer = p.from && p.sectionId.startsWith('unit:') ? p.sectionId.slice(5) : null;
    const into = bearer
      ? (grantedTo.get(bearer) ?? grantedTo.set(bearer, new Set()).get(bearer)!)
      : granted;
    for (const m of text.matchAll(/\^\^([^^]+)\^\^/g)) into.add(normKeyword(m[1]!));
  }
  const keywordsOf = (u: Unit, id?: string) =>
    new Set([
      ...u.keywords.map(normKeyword),
      normKeyword(u.name),
      ...granted,
      ...((id && grantedTo.get(id)) || []),
    ]);
  const vocabulary = new Set(granted);
  for (const u of units.values()) for (const k of keywordsOf(u)) vocabulary.add(k);
  for (const ks of grantedTo.values()) for (const k of ks) vocabulary.add(k);

  const keywords = new Map<string, Set<string>>();
  for (const u of list.units) {
    const w = units.get(u.entryId);
    // No warscroll, or a hero built on the Anvil of Apotheosis (its keywords are picks we don't
    // read): assume it could be anyone.
    keywords.set(
      u.id,
      w && !/^Anvil of Apotheosis/i.test(w.name) ? keywordsOf(w, u.id) : vocabulary,
    );
  }
  for (const [id, w] of summonable) keywords.set(id, keywordsOf(w));

  // What each ability needs, when every keyword it names is one we know (a typo or an unusual
  // phrase upstream mustn't hide an ability). A name we don't know in front of keywords we do
  // ("**^^Drothkeepers Priest^^**", the army renamed upstream) still needs the rest: a Priest.
  for (const p of all) {
    const needs = friendlyNeeds(p.ability.declare || p.ability.usedBy || '')?.map((alt) =>
      alt.map((phrase) => knownTail(phrase, vocabulary)),
    );
    if (needs?.every((alt) => alt.every((phrase) => phrase !== null)))
      p.needs = needs as string[][];
  }

  if (fury)
    for (const p of all) {
      p.special = SPECIAL[p.ability.id];
      p.rage = p.special === 'pain' ? { min: 0, max: Infinity, bump: false } : rageUseOf(p.ability);
    }

  const abilities = new Map(all.map((a) => [a.key, a] as const));
  return { sections, abilities, tactics, manifestations, missing, keywords, fury };
}

/**
 * The opponent's army, read-only: their list's index without the core rules and season rules
 * (the same for both armies), and with their unit ids prefixed `opp:` so marking one of their
 * units destroyed never touches one of yours (both lists can share a manifestation, or even be
 * the same saved list).
 */
export function buildOpponentIndex(list: ListSnapshot, armies: Army[], core: Core): PlayIndex {
  const index = buildPlayIndex(list, armies, core);
  const opp = (id: string) => `opp:${id}`;
  const sections = index.sections
    .filter((s) => s.kind !== 'core' && s.id !== 'season')
    .map((s) => (s.unitId ? { ...s, unitId: opp(s.unitId) } : s));
  const keep = new Set(sections.map((s) => s.id));
  return {
    ...index,
    sections,
    abilities: new Map([...index.abilities].filter(([, a]) => keep.has(a.sectionId))),
    manifestations: index.manifestations.map(opp),
    keywords: new Map([...index.keywords].map(([id, k]) => [opp(id), k])),
  };
}
