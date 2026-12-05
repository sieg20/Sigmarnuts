/**
 * The app-facing data model. Everything the UI reads is validated against these schemas at build
 * time, and the TypeScript types are inferred from them (single source of truth).
 *
 * Rich text fields (effect, declare, descriptions) keep the upstream markup:
 *   `**bold**` and `^^keyword^^` (usually combined as `**^^Keyword^^**`).
 * Use `parseRichText` from `text.ts` to tokenise them for rendering.
 */
import { z } from 'zod';

export const Phase = z.enum([
  'deployment',
  'startOfBattleRound',
  'startOfTurn',
  'hero',
  'movement',
  'shooting',
  'charge',
  'combat',
  'endOfTurn',
]);
export type Phase = z.infer<typeof Phase>;

export const Timing = z.object({
  /** Raw timing text, e.g. "Once Per Turn (Army), Any Combat Phase". */
  raw: z.string(),
  phase: Phase.optional(),
  /** Whose turn/phase: "Your Hero Phase" -> you, "Enemy ..." -> enemy, "Any ..." -> any. */
  player: z.enum(['you', 'enemy', 'any']).optional(),
  frequency: z
    .enum(['oncePerBattle', 'oncePerBattleRound', 'oncePerTurn', 'oncePerPhase'])
    .optional(),
  /** "(Army)" limit: once per X for the whole army rather than per unit. */
  army: z.boolean(),
  /** Reaction trigger text when the timing is "Reaction: ...". */
  reaction: z.string().optional(),
});
export type Timing = z.infer<typeof Timing>;

export const AbilityKind = z.enum(['passive', 'activated', 'spell', 'prayer', 'command', 'other']);
export type AbilityKind = z.infer<typeof AbilityKind>;

export const Ability = z.object({
  id: z.string(),
  name: z.string(),
  kind: AbilityKind,
  /** Upstream profile type name, e.g. "Ability (Activated)". */
  profileType: z.string(),
  /** Colour band used on warscroll cards (Green, Red, Orange, Purple, Gray, Blue, Yellow, Black...). */
  color: z.string().optional(),
  /** Upstream ability category, e.g. Offensive, Defensive, Movement, Control, Special, Rallying. */
  category: z.string().optional(),
  timing: Timing.optional(),
  declare: z.string().optional(),
  effect: z.string(),
  keywords: z.array(z.string()),
  castingValue: z.string().optional(),
  chantingValue: z.string().optional(),
  /** Command point cost (command abilities). */
  cost: z.string().optional(),
  usedBy: z.string().optional(),
  /** Any other characteristics (e.g. Blood Tithe Points, Fate Points, Unlock Condition). */
  extra: z.record(z.string()),
});
export type Ability = z.infer<typeof Ability>;

export const Weapon = z.object({
  name: z.string(),
  type: z.enum(['melee', 'ranged']),
  range: z.string().optional(),
  attacks: z.string(),
  hit: z.string(),
  wound: z.string(),
  /** Rend as printed upstream ("1" means -1 to save; "-" means none). */
  rend: z.string(),
  damage: z.string(),
  /** Weapon abilities, e.g. ["Crit (Auto-wound)", "Charge (+1 Damage)"]. */
  abilities: z.array(z.string()),
  /** Model(s) in the unit that carry this weapon. */
  models: z.array(z.string()),
  /** True when the weapon is one of several options rather than always present. */
  optional: z.boolean(),
});
export type Weapon = z.infer<typeof Weapon>;

export const ModelGroup = z.object({
  name: z.string(),
  min: z.number(),
  max: z.number(),
  baseSize: z.string().optional(),
});
export type ModelGroup = z.infer<typeof ModelGroup>;

export const UnitStats = z.object({
  move: z.string().optional(),
  health: z.string().optional(),
  save: z.string().optional(),
  control: z.string().optional(),
  /** Manifestations only. */
  banishment: z.string().optional(),
});

export const RegimentOption = z.object({
  /** A keyword ("WARRIOR CHAMBER"), builder category ("Stormcast Exemplar") or unit name ("Gryph-hounds"). */
  name: z.string(),
  kind: z.enum(['keyword', 'unit']),
  /** "hero": fills the extra hero slot; "option": a regular regiment option. */
  slot: z.enum(['option', 'hero']),
  /** Max number in the regiment; absent = any number ("Any WARRIOR CHAMBER"). */
  max: z.number().optional(),
});
export type RegimentOption = z.infer<typeof RegimentOption>;

export const Unit = z.object({
  /** Upstream selection entry id (stable across data updates). */
  id: z.string(),
  slug: z.string(),
  /** Full upstream name, e.g. "Celestant-Prime, Hammer of Sigmar". */
  name: z.string(),
  /** Display split of the name: "Celestant-Prime" / "Hammer of Sigmar", "Lord-Celestant" / "on Dracoth". */
  title: z.string(),
  subtitle: z.string().optional(),
  points: z.number().optional(),
  /** Primary category, e.g. HERO, INFANTRY, MONSTER, MANIFESTATION, FACTION TERRAIN. */
  role: z.string(),
  /** Rules keywords (upper-case categories), e.g. HERO, INFANTRY, WARD (5+), STORMCAST ETERNALS. */
  keywords: z.array(z.string()),
  /** Non-keyword builder categories (e.g. "Legends", "Stormcast Exemplar"). */
  tags: z.array(z.string()),
  legends: z.boolean(),
  unique: z.boolean(),
  ward: z.string().optional(),
  wizard: z.number().optional(),
  priest: z.number().optional(),
  stats: UnitStats,
  weapons: z.array(Weapon),
  abilities: z.array(Ability),
  models: z.array(ModelGroup),
  /** Number of models in the unit at its default size. */
  unitSize: z.number(),
  publication: z.string().optional(),
  /** Hidden rule notes attached to the unit (other than base size). */
  notes: z.array(z.object({ name: z.string(), text: z.string() })),
  /** True when upstream hides this unit by default (e.g. only shown in some battle packs). */
  conditional: z.boolean(),
  /**
   * What this hero may take in its regiment when it is the Regimental Leader (display only;
   * full legality is evaluated by the list builder). Empty for non-heroes.
   */
  regimentOptions: z.array(RegimentOption),
});
export type Unit = z.infer<typeof Unit>;

/** A pickable option that grants abilities: formation, heroic trait, artefact, lore... */
export const Option = z.object({
  id: z.string(),
  name: z.string(),
  points: z.number().optional(),
  abilities: z.array(Ability),
  /** Restrictions text such as "**^^Hero^^** only". */
  restrictions: z.string().optional(),
  /** Manifestation units summoned by this option (manifestation lores). */
  manifestations: z.array(z.string()),
  conditional: z.boolean(),
});
export type Option = z.infer<typeof Option>;

export const OptionGroup = z.object({
  name: z.string(),
  options: z.array(Option),
});

export const OptionTable = z.object({
  /** e.g. "Heroic Traits", "Artefacts of Power". */
  name: z.string(),
  groups: z.array(OptionGroup),
});
export type OptionTable = z.infer<typeof OptionTable>;

export const GrandAlliance = z.enum(['Order', 'Chaos', 'Death', 'Destruction']);
export type GrandAlliance = z.infer<typeof GrandAlliance>;

export const Army = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
  /** For Armies of Renown: the parent faction's slug. */
  parent: z.string().optional(),
  kind: z.enum(['faction', 'armyOfRenown']),
  grandAlliance: GrandAlliance.optional(),
  legends: z.boolean(),
  revision: z.number(),
  battleTraits: z.array(Ability),
  formations: z.array(Option),
  enhancements: z.array(OptionTable),
  spellLores: z.array(Option),
  prayerLores: z.array(Option),
  manifestationLores: z.array(Option),
  units: z.array(Unit),
});
export type Army = z.infer<typeof Army>;

export const ArmySummary = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
  kind: z.enum(['faction', 'armyOfRenown']),
  parent: z.string().optional(),
  grandAlliance: GrandAlliance.optional(),
  legends: z.boolean(),
  unitCount: z.number(),
});
export type ArmySummary = z.infer<typeof ArmySummary>;

export const Manifest = z.object({
  schemaVersion: z.number(),
  dataRepo: z.string(),
  dataCommit: z.string(),
  gameSystemRevision: z.number(),
  generatedAt: z.string(),
  armies: z.array(ArmySummary),
  warnings: z.array(z.string()),
});
export type Manifest = z.infer<typeof Manifest>;

export const BattlePack = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
  kind: z.enum(['matched', 'pathToGlory']),
});
export type BattlePack = z.infer<typeof BattlePack>;

/** A named rule with plain text, e.g. weapon abilities ("Crit (Mortal)") or terrain rules ("Cover"). */
export const GlossaryRule = z.object({
  id: z.string(),
  name: z.string(),
  category: z.enum(['weapon', 'terrain', 'other']),
  text: z.string(),
});
export type GlossaryRule = z.infer<typeof GlossaryRule>;

/** A core ability attached to keywords, e.g. WARD (5+) -> "Ward Save", FLY -> "Fly". */
export const KeywordAbility = z.object({
  keywords: z.array(z.string()),
  ability: Ability,
});
export type KeywordAbility = z.infer<typeof KeywordAbility>;

export const BattleTacticCard = z.object({
  id: z.string(),
  /** The card's selection entry ids (one per battle pack that lists it), as a list stores them. */
  entryIds: z.array(z.string()),
  name: z.string(),
  tiers: z.array(
    z.object({
      tier: z.string(),
      /** Objective name, e.g. "Cut Off The Head". */
      title: z.string(),
      text: z.string(),
    }),
  ),
  /** Slugs of the battle packs this card is used in. */
  battlePacks: z.array(z.string()),
});
export type BattleTacticCard = z.infer<typeof BattleTacticCard>;

export const RegimentOfRenown = z.object({
  /** Upstream force entry id. */
  id: z.string(),
  slug: z.string(),
  name: z.string(),
  points: z.number().optional(),
  abilities: z.array(Ability),
  units: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      count: z.number(),
      /** Slug of an army file that contains this unit's warscroll; absent = it's in `Core.units`. */
      army: z.string().optional(),
    }),
  ),
  legends: z.boolean(),
});
export type RegimentOfRenown = z.infer<typeof RegimentOfRenown>;

/** A universal ability every army can use (written by hand, see `src/core-abilities.ts`). */
export const CoreAbility = z.object({
  /** season: the battle pack's season rules (fury and rage dice in the 2026-27 handbook). */
  group: z.enum(['core', 'command', 'magic', 'season']),
  ability: Ability,
  /** A clarification shown under the card (a consequence of other rules, a recent change). */
  note: z.string().optional(),
});
export type CoreAbility = z.infer<typeof CoreAbility>;

export const CoreAbilities = z.object({
  /** Which rules these follow. */
  source: z.string(),
  /** General rules the abilities depend on (command points, casting...). */
  notes: z.array(
    z.object({
      name: z.string(),
      text: z.string(),
      group: z.enum(['core', 'season']).optional(),
    }),
  ),
  /** The battle pack the season rules belong to, and which battle pack ids use them. */
  season: z.object({ name: z.string(), battlePacks: z.array(z.string()) }),
  abilities: z.array(CoreAbility),
});
export type CoreAbilities = z.infer<typeof CoreAbilities>;

export const Core = z.object({
  battlePacks: z.array(BattlePack),
  /** Not in the upstream data: written in our own words. */
  coreAbilities: CoreAbilities,
  keywordAbilities: z.array(KeywordAbility),
  rules: z.array(GlossaryRule),
  battleTacticCards: z.array(BattleTacticCard),
  /** Universal manifestation lores any wizard army can take. */
  manifestationLores: z.array(Option),
  manifestations: z.array(Unit),
  regimentsOfRenown: z.array(RegimentOfRenown),
  /** Warscrolls of Regiment of Renown units that no army file contains. */
  units: z.array(Unit),
});
export type Core = z.infer<typeof Core>;

export const SCHEMA_VERSION = 3;

/** `generated/roster/index.json`: what the list builder needs before loading an army's data. */
export const RosterIndex = z.object({
  gameSystemId: z.string(),
  regimentsOfRenownId: z.string().nullable(),
  /** Top-level forces a new list can use, oldest first (names without decoration). */
  battlePacks: z.array(z.object({ id: z.string(), name: z.string() })),
  /** Child forces that take their units from the Regiments of Renown catalogue. */
  regimentOfRenownForces: z.array(z.string()),
  /**
   * Battle packs (ids) in which each army (by catalogue id) can add a regiment. Battle packs
   * list the armies they allow; an army no pack lists (e.g. some Path to Glory-only Armies of
   * Renown) maps to [].
   */
  battlePacksByArmy: z.record(z.array(z.string())),
});
export type RosterIndex = z.infer<typeof RosterIndex>;
