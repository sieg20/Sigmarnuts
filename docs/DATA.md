# Upstream data notes (BattleScribe / opengameproject/aos-data)

Things learned about the data format. Add to this whenever you discover something.

## Files

- `Age of Sigmar 4.0.gst`: game system. Cost types, profile types, ~195 categories (keywords),
  publications, force entries (battle packs: GHB 2024-25, 2025-26, **✦ GHB 2026-27**, Path to
  Glory variants; plus one force entry per Regiment of Renown and the `Regiment` /
  `Auxillary Units` child forces), core rules.
- `<Faction>.cat` (`library="false"`): the playable faction. Root `entryLinks` = the unit
  roster (with **points on the link's `<costs>`**). Root `selectionEntries` = Battle Formation /
  Spell/Prayer/Manifestation Lore pickers. `sharedSelectionEntries` = "Battle Traits: X".
  `sharedSelectionEntryGroups` = Artefacts of Power, Battle Formations, Heroic Traits,
  Spell/Prayer/Manifestation Lores, plus Path to Glory groups (Battle Wounds + Scars, Paths,
  Scars of War).
- `<Faction> - Library.cat` (`library="true"`): the unit definitions (warscrolls) as
  `sharedSelectionEntries` of `type="unit"`.
- `<Faction> - <Army of Renown>.cat`: AoR. Some import their content from a shared library
  catalogue via `catalogueLink importRootEntries="true"`: `þ Big Waaagh!`,
  `þ Legions of Nagash [LEGENDS]`, `þ The Duardin Ascendant [LEGENDS]`.
- `Lores.cat` (`❖ Lores`): lores shared by factions. `Regiments of Renown.cat` (`۞ ...`).
  `Path to Glory - *.cat` (`✦ ...`). Every faction imports Lores + all PtG catalogues with
  `importRootEntries`; these are **not** army content.
- Name prefixes `✦ ❖ þ ۞` are sort hacks; `[LEGENDS]` in a catalogue name marks a Legends army.

## Units

- Unit entry: `selectionEntry type="unit"` with `categoryLinks` (keywords; `primary="true"`
  marks the role: HERO, INFANTRY, CAVALRY, MONSTER, BEAST, WAR MACHINE, FACTION TERRAIN...).
- Upper-case category names are rules keywords (`WARD (5+)`, `WIZARD (1)`, `PRIEST (1)`,
  `UNIQUE`, faction names). Mixed-case ones are builder categories (`Legends`,
  `Stormcast Exemplar`, `Warrior Chamber Infantry`...).
- **Legends** units carry the `Legends` category.
- Profiles on the unit: `Unit` (Move/Health/Save/Control) or `Manifestation`
  (Move/Health/Save/Banishment), plus `Ability (...)` profiles.
- Models: child `selectionEntry type="model"` with `min`/`max` constraints (`scope="parent"`).
  Base size is a hidden rule named `Base Size` on the model entry.
- Weapons: `upgrade` entries under models with `Melee Weapon` (Atk/Hit/Wnd/Rnd/Dmg/Ability) or
  `Ranged Weapon` (+Rng) profiles. **Rend is positive** ("1" = -1). Weapon abilities are a
  comma-separated string ("Crit (Auto-wound), Charge (+1 Damage)").
- Each unit gets an entry link to `General` and (on the faction link) to
  `Battle Wounds + Scars` (PtG). Neither is warscroll content.
- Some units appear twice with seasonal variants, e.g. `Iridan the Witness (Scourge of Aqshy)`,
  hidden by default (`hidden="true"` + modifiers that unhide them for a battle pack).

## Abilities

Profile types: `Ability (Passive)`, `(Activated)`, `(Spell)`, `(Prayer)`, `(Command)`,
`(Blood Tithe)`, `(Fate)`. Attributes `Color` (card colour) and `Type` (Offensive, Defensive,
Movement, Control, Special, Rallying, Shooting...). Characteristics: `Timing`, `Declare`, `Effect`,
`Keywords`, `Casting Value`, `Chanting Value`, `Cost` (command points), `Used By`.

Timing strings follow a small grammar; see `packages/aos-data/src/timing.ts`:
`[Once Per Battle|Battle Round|Turn|Phase [(Army)], ](Your|Enemy|Any) <Phase> Phase`,
`Start/End of (Your|Enemy|Any) Turn`, `Deployment Phase`, `Start of (First) Battle Round`,
`Reaction: <trigger>`. A few upstream entries have double spaces or omit `Reaction:`.

Text markup: `**bold**`, `^^keyword^^`, usually combined as `**^^Stormcast Eternals^^**`.

## Enhancements

Groups nest: `Heroic Traits` → (link, `flatten="true"`) → `Aspects of Azyr` → entries with
ability profiles and optional `pts` costs. Restrictions are a hidden rule
"Enhancement Restrictions" (e.g. "**^^Hero^^** only"). Seasonal tables (Aqshian Artefacts,
Thyrian Wonders, Hallmarks of Hel's Claw...) are hidden by default.

## Regiment options

Not stored as text lists. The `Regiment` force entry (`376a-…`) is generic (Regimental Leader
min/max 1, unit cap 4, or 5 with the General). Options come from the **leader's own entry**:

- A modifier group on the hero (link or target) gated by `condition self instanceOf
<Regimental Leader>` contains modifiers like
  `affects="self.entries.recursive.<X>" field="category" scope="force" type="add"
value="<Regimental Option | Regimental Hero>"`. `<X>` is a category id (e.g. WARRIOR CHAMBER,
  or a builder category like `Stormcast Exemplar`) or a **unit's entry-link id** in the faction
  catalogue (e.g. Gryph-hounds).
- The "0-N" limit is `<X>`'s own `scope="force"` max constraint: base value (-1 = any), or the
  value a `set` modifier gives it when its conditions mention this leader's link id/entry id.
- Category ids are looked up by name in the `.gst`: `Regimental Leader`, `Regimental Option`,
  `Regimental Hero`.

Implemented for display in `packages/aos-data/src/extract/regiments.ts` (497 of 515 faction
heroes covered). The rest are custom "Anvil of Apotheosis" heroes (options in hidden rules
text), Legends units, and special characters (Gotrek, the Shadow Queen, Lorai).

## Core content (game system + shared catalogues)

- **Keyword abilities**: `.gst` `categoryEntries` with `infoLinks` to `sharedProfiles`
  (HERO → Guarded Hero; WARD (6+..3+) → Ward Save; FLY → Fly). Shared profiles with no keyword:
  Beast, Activate Place of Power (two variants with the same name).
- **Glossary**: `.gst` `sharedRules`: weapon abilities (Crit (2 Hits/Auto-wound/Mortal),
  Anti-X, Charge (+1 Damage), Companion, Shoot In Combat) and terrain rules (Cover,
  Impassable, Obscuring (two hidden copies), Place of Power, Unstable).
- **Battle packs**: `.gst` force entries with cost `Force Category - GHB` = 1 (matched play) or
  `Force Category - PTG` = 1 (Path to Glory).
- **Battle tactic cards**: `.gst` root entry `Battle Tactic Cards` → two groups (GHB 2025-26 and
  2026-27, told apart by battle-pack force ids in their `hidden` modifiers) → entries with a
  `Battle Tactic Card` profile; characteristics Affray/Strike/Domination as "Title:\nText".
- **Universal manifestation lores**: `Lores.cat` shared group `Manifestation Lores`; the
  manifestation warscrolls are `.gst` `sharedSelectionEntries` of `type="unit"`.
- **Not in the data:** the universal core abilities (Rally, All-out Attack/Defence, Redeploy,
  Counter-charge, Covering Fire, At the Double, Power Through...). We must write these
  ourselves (paraphrased, not copied) for Battle View.

## Regiments of Renown

- `.gst` has one `forceEntry` per RoR (`hidden="true"`; name, `pts` cost). Battle-pack forces
  `forceEntryLink` to all of them. Several "RoR-like" forces are seasonal extras: Regiment of
  Ghyran (Ghyranite units), Realmstone Innovator / Warped Saboteur / Sinister Nullifier /
  Weird-Crafta, Heroes of the Jade Abbey [LEGENDS].
- `Regiments of Renown.cat`: a `sharedSelectionEntry` "Regiment of Renown: <name>" holds the
  RoR's abilities (unhidden by `condition childId=<force id> scope="force"`). Root `entryLinks`
  are the units: each has min/max `scope="force"` constraints of 0 and a modifier group gated
  on `<force id>` that sets them to the unit count.
- **Which factions may take an RoR is not easy to read off** (the force entries are only
  unhidden when the primary catalogue is the RoR catalogue). Left for the Phase 2 engine.

## Legality (Phase 2 notes)

Conditions use scopes `self`, `parent`, `ancestor`, `force`, `roster`, `primary-catalogue`,
`root-entry`, plus newer `localConditionGroups` and `repeats`. Modifier `affects` takes
`self.entries.recursive[.<id>]`, `profiles.Unit`, `profiles.Melee Weapon`. Constraints can be
`automatic="true"`. Evaluate generically.

Cost types: `points` (pts), plus hidden `Destiny Points`, `Force Category - PTG`,
`Force Category - GHB` (used as flags in conditions, e.g. `childId="any" field="<costTypeId>"`).

## Known quirks

- 13 duplicate ids inside `Hedonites of Slaanesh - Library.cat`, 1 in the `.gst` (first wins).
- No licence file in the upstream repo.
