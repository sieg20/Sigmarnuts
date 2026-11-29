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

export const SCHEMA_VERSION = 1;
