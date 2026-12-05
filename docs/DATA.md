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
`Reaction: <trigger>`. A few upstream entries have double spaces or omit `Reaction:` (some of
those start "Opponent declared …"). Others seen: `End of (the final) Battle Round`,
`Start of Battle`, and `CombatPhase` with no space. A timing of just `Passive` means always on.

Text markup: `**bold**`, `^^keyword^^`, usually combined as `**^^Stormcast Eternals^^**`.
One markup span can hold several keywords (`**^^Ossiarch Bonereapers Wizard^^**`), sometimes
plural (`**^^Skyvessels^^**`). Army of Renown keywords aren't always on the warscrolls: the
Lethis prayer lore needs a "Lethis Priest", but the Raven Priest of Morrda has no LETHIS keyword.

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
  Counter-charge, Covering Fire, At the Double, Power Through...). They are written by hand in
  `src/core-abilities.ts` (paraphrased, not copied) and merged into `core.json`.
- Upstream "Used By" on reaction abilities is parsed into `Ability.usedBy`.
- **Fury and rage dice (General's Handbook 2026-27 season rules) are not in the data either.**
  The `.gst` never mentions fury level, rage dice, Raising the Heat, Simmering Rage, Eruption of
  Fury or Fight Through the Pain (checked at `57a757a`, the latest upstream commit on
  2026-12-05), yet ~107 faction abilities in ~50 army files spend rage dice or read the fury
  level. The four season abilities and the fury/rage rules are written by hand in
  `src/core-abilities.ts` (group `season`, `SEASON.battlePacks` = the GHB 2026-27 force id),
  following the handbook as given on Wahapedia (the user checked it against the printed book).
  Faction texts phrase costs as "Spend 1 rage dice." (mandatory), "You can spend 1 rage dice. If
  you do:" (optional), "spend up to 3", "Spend any number of", "Spend 1 rage dice for each
  target"; most add "If your opponent's fury level is lower than yours, they must increase their
  fury level by 1, to a maximum of 7" (a faction-text rule, not a handbook one). Many also say
  "rage dice" un-bolded (Ironjawz, Kruleboyz, Flesh-eater Courts).
- Activate Place of Power: the `.gst` only has the 2024-25 and 2025-26 versions (two shared
  profiles with the same name; Ghyran options). The 2026-27 version (Ignite Fury / Channel Wrath
  / Dizzying Rage) is in the Core Rules' "Terrain 2026-27" module that the battle pack uses
  (Wahapedia core rules page, 1.2), so it is hand-written with the season rules too, and the
  glossary tooltip uses it instead of the upstream ones. Which battleplans place a Place of
  Power is only on the battleplan maps, not in text.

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

- **`localConditionGroup type="always"`** (with `repeats`, which can be negative) is New
  Recruit's weighted count: it never gates anything; it adds `floor(count / value) * repeats`
  to the modifier's repeat total. Only `Big Waaagh!.cat` uses it (on 27 heroes): -1 per
  Ironjawz Regimental Leader, +1 per Kruleboyz one, and the "equal numbers of regiments" error
  applies when the total isn't 0. So a modifier can apply a negative number of times; the
  engine applies it whenever the total isn't 0.
- **Constraints written on a `categoryEntry`** (~110 categories: "Stormcast Exemplar",
  "Headstompa", "Mob Wrangler", "Legion Subcommander", "Maw Nomad", "Herd Alpha"...): typically
  max 0 per force (`scope="force"`, `includeChildSelections`), raised to 1 by the category's
  own modifiers when a particular leader leads the Regiment. Units _gain_ the category (through
  their modifier groups) when they're a non-leader in a Regiment with a leader, so the limit
  means "only under this leader". They apply to every selection holding the category; the
  engine evaluates the category's modifiers against the force.
- **Own-modifier order matters.** A unit's plain modifiers (e.g. "hidden unless it has the
  Regimental Option category") can depend on categories its own modifier _groups_ add (incl.
  the set-primary Regimental Leader). The engine applies a selection's category modifiers first,
  then the rest (see DECISIONS.md, 2026-12-04).
- **Battle packs whitelist armies.** The Regiment force link in each GHB battle pack is hidden
  by default and unhidden by conditions listing catalogue ids, so an army missing from a pack's
  list can't take any Regiment there. As of `57a757a`: Beastclaw Alfrostun, Matriarch's Mob and
  Stomper Tribe are in no battle pack (they import Path to Glory catalogues); Khazalite Fyrd of
  Fyrepeak, Throng of Valankrom and Throngankor Alliance are only in GHB 2026-27. The build
  records this as `index.json` `battlePacksByArmy`.
- A **Legends army** (every unit [LEGENDS]) can't add anything until the roster's "Allow
  Legends" option is ticked; the builder ticks it when such a list is created.

## Rosters (how a list is encoded)

- A roster has one top-level force per battle pack (`General's Handbook 2025-26` etc., in the
  `.gst`), using the army's catalogue. Its categories are Configuration, Reference, Army
  Composition and FACTION TERRAIN (max 1 per roster): battle formation, lores, battle traits,
  faction terrain and Battle Tactic Cards (min 1 per roster in GHB 2025-26; pick 2 cards) go here.
- Units go in **child forces** linked from the battle pack (`forceEntryLinks`): `Regiment`
  (min 1, max 5 per roster; max 4 selections, 5 if it contains the General), `Auxillary Units`
  (sic), and one hidden force per Regiment of Renown. Regiment/Auxiliary are unhidden only when
  the child force uses the same catalogue as its parent; a RoR force is unhidden when its
  catalogue is `۞ Regiments of Renown` (`primary-catalogue`) and the parent force's catalogue
  is one of the listed factions (`parent instanceOf <catalogue>`).
- A hero becomes the `Regimental Leader` (`set-primary`) when it's the first in a Regiment;
  other heroes are hidden unless they get `Regimental Hero`. Non-hero units are hidden in a
  Regiment unless they get `Regimental Option` from the leader's `affects` modifiers.
- `General` is an upgrade under every hero (min 1 / max 1 per roster, hidden for heroes that
  aren't leaders and in Auxiliary Units). Enhancements are groups under each hero
  (`Heroic Traits`, `Artefacts of Power`, ...), max 1 per roster and 1 per hero; seasonal
  tables are hidden/unhidden by battle pack.
- Models are `model` entries under units with min = max scoped to the parent (e.g. 5
  Vindictors); "Reinforced" is an upgrade that doubles points (`multiply`) and raises the model
  limits via `increment` with `<repeat>` on `root-entry`. Weapons sit under models
  (min/max 1 per model); loadout choices are groups under the model ("Wargear Options").
- Units of a RoR are root entry links of the RoR catalogue with max 0, set to the unit count
  when the force is that RoR.
- Some AoRs carry their own rules as `add error` modifiers (e.g. Big Waaagh!: equal numbers of
  Ironjawz- and Kruleboyz-led regiments).
- `Lores.cat` and the Path to Glory catalogues link to every faction library.
- Battle packs: the visible top-level forces with child forces are GHB 2024-25, GHB 2025-26,
  `✦ General's Handbook 2026-27` (the newest; the leading symbol is decoration) and four Path to
  Glory packs. The other top-level forces are the hidden child forces (Regiment, Auxiliary,
  RoRs), which battle packs reach through `forceEntryLinks`.
- Which child forces take units from the RoR catalogue isn't stated anywhere; the RoR
  catalogue's entries refer to their force's id in conditions ("only in this force"). The
  **raw** RoR catalogue also mentions the Regiment force id in profile modifiers, so test this
  on the engine bundle (profile modifiers stripped), as `build.ts` does.
- Top-level categories that aren't army choices: `Reference` (e.g. "Battle Traits: Stormcast
  Eternals", a printout entry with no children) and `Configuration` (New Recruit settings:
  "Allow Legends", which unlocks Legends units, and "Hide Core Abilities", display only).
- The battle packs' `add error` modifiers include New Recruit UI help ("...under the Forces
  selector... click the + on mobile or check the sidebar panel on desktop") next to the real
  rule ("needs at least 1 Regiment"); the builder drops the UI help.
- Limits on pick-one choices often sit on an **outer** group: heroic traits are groups per
  source ("Aspects of Azyr") inside a group limited to 1 per army; battle formations are
  limited to 1 per army, not per selection.
- Leaders that may take other heroes use a **two-step chain** (Skaven, Lord Skreech
  Verminking): a non-leader hero's own modifier adds a marker category (`649-9363-...`) in a
  Regiment with a leader; the leader's `affects=self.entries.recursive.<marker>` modifier adds
  the permission category (`8f4b-1fa6-...`); the hero is hidden unless it has the permission.
  So an outside modifier can depend on a category the target gives itself; the engine re-applies
  outside modifiers when that happens (`computeSel`).
- Some entries repeat the same constraint: The Burning Head's Flaming Maw (Primal Energy lore)
  has two identical "min 1 / max 1 per parent" pairs. Anything applying constraints one by one
  must keep its count current between them.
- Battle tactic cards: the card's `Battle Tactic Card` profile id is not the selection entry id
  a roster stores, and each battle pack lists the cards as separate entries; match by entry id
  (`BattleTacticCard.entryIds`), not by the profile id.
- Most Regiments of Renown have a shared `Regiment of Renown: X` entry holding their abilities.
  Single-unit regiments (Mask of the Deceiver, Rogue Engine, Cogfort Raiders) have none; their
  rules are on the unit's warscroll. Their units are still found through the RoR catalogue's
  entry links conditioned on the force id.
- Display data option ids (formations, lores, enhancements) equal the selection entry ids the
  roster engine offers, across all 101 armies, with one exception: The Iron March's prayer lore
  is offered as its single prayer ("The Chant of Iron", `5088-...`), while the extracted lore
  is "Prayer Lore: The Iron March" (`05ac-...`).

## Other tools' list text

- The official app's export (seen with App 1.19.0 / Data 342): title `Name 1950/2000 pts`, then
  the faction, the battle formation, the battle pack (curly apostrophe: `General’s Handbook
2025-26`), `Drops: n`, `Spell Lore - X`, `Manifestation Lore - X`, `Battle Tactic Cards: A,
B`; sections `General’s Regiment` (first, unnumbered) then `Regiment 1`, `Regiment 2`; units
  `• Name (points)` with points including reinforcement; under a unit, indented `• General`,
  enhancement names (no "Artefact"/"Heroic Trait" label), `• Reinforced`; then
  `Faction Terrain: X`; footer `Created with Warhammer Age of Sigmar: The App` and
  `App: x | Data: y`. Copies found online sometimes lack the faction line. Auxiliary units,
  Regiments of Renown, prayer lores and weapon options weren't in the sample: we write
  `Auxiliary Units`, `Regiment of Renown: Name (points)` and `Prayer Lore - X` by analogy.

## Known quirks

- `<repeat>` has a `repeats` attribute while `<modifier>` has a `<repeats>` container; parsers
  that flatten containers by name must not confuse them (ours did until 2026-11-30).

- 13 duplicate ids inside `Hedonites of Slaanesh - Library.cat`, 1 in the `.gst` (first wins).
- Meatfist (Gloomspite AoR): Grell Firefist has no Regimental Leader modifier there, so in a
  regiment with a Tyrant the Tyrant leads and Grell isn't allowed. Upstream data, left as is.
- No licence file in the upstream repo.
