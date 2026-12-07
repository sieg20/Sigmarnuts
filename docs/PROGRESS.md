# Progress

The live handoff document. **Update it at the end of every session.**

## Current status (2026-12-05)

**Phase 0 is complete. Phase 1 (rules browser) is usable (1 item left: offline download). Phase 2 (list
builder) is usable: the legality engine (`packages/roster`), its browser data, the builder
screens (`/lists`), import/export (app-format text both ways, share links, backups, print) and
moving units between regiments (drag or "Move to…") work; folders/tags are left.
Phase 5 (play mode) slice 1 is built: `/play` (battle view + game tracker), see "Phase 5 play
mode" below. Slice 2a (swapping lists: QR code, share menu, the opponent's list kept in a game)
is built (session 9), committed and pushed (`926639b`). Slice 2b (Opponent tab: their
abilities this phase, army rules, units; their battle tactics on Score) is built (session 10), committed and pushed (`88bd79f`). The General's Handbook 2026-27 fury level / rage dice rules are on the rules page
and tracked in play mode (session 7). Session 12 (prayers no Priest can chant left out of the
Opponent tab's Army rules, and two keyword gaps) is committed and pushed.**
Drag-and-drop is committed and pushed (`62653ba`). Play mode slice 1 is committed and pushed
(2026-12-05). Fury and rage dice (session 7) and Ignite Fury + reactions by phase (session 8) are committed and pushed. CI / GitHub Pages runs since `3a02cf9` (passed) weren't checked (no `gh` CLI on
this machine). Nothing is half-finished.

### Try it

**Online:** GitHub Pages, https://sieg20.github.io/Sigmarnuts/ (repo `sieg20/Sigmarnuts`),
rebuilt and deployed by `.github/workflows/pages.yml` on every push to `main`.

On Windows, double-click **`Start Realmforge.bat`** in the repo root: it installs, fetches the data
and rebuilds only when needed (`scripts/needs-build.mjs` compares file times with the last
build), starts the server and opens the browser; if it is already running it just opens it.
By hand:

```bash
npm install
npm run data      # fetch + build the game data (first time / after a data bump)
npm run build     # production build of the web app (~3,200 static pages)
npm start         # http://localhost:3000
```

(`npm run dev` for a dev server with hot reload; the service worker only runs in `npm start`,
and dev mode unregisters a worker left over from an `npm start` run on the same address.)

### What works

- **Data** (`packages/aos-data/generated/`): 101 armies (27 factions + 74 Armies of Renown),
  3,061 unit entries, `core.json` (battle packs, keyword abilities, glossary, 12 battle tactic
  cards, universal manifestations, 84 Regiments of Renown). 0 warnings. `npm run data:diff`
  reports changes between upstream commits.
- **Web app** (`apps/web`, Next.js 16):
  - Home: factions by Grand Alliance with unit/AoR counts.
  - Faction page: Armies of Renown links, warscrolls grouped by role, battle traits,
    formations, enhancements (seasonal tables flagged), lores; sticky section nav.
  - Warscroll page: stats (incl. ward), ranged/melee weapon tables (rend shown as -1),
    ability cards coloured by type, regiment options, keywords, models/base sizes, "Also in"
    links to other armies with the same warscroll.
  - Rules: core abilities, commands and magic abilities (written in our own words, 2026-27
    rules), glossary, keyword abilities, battle tactics by battle pack, universal manifestation
    lores (+ warscrolls at `/rules/unit/<slug>`), Regiments of Renown page.
  - Tooltips for keywords (Ward, Fly), weapon abilities (Crit, Anti-X, Charge...) and core
    abilities named in rules text (Run, Shoot, Charge, Fight...), on hover, focus and tap.
  - Ability cards show "Used by" for reactions (it was parsed but not shown before).
  - Ctrl+K (or `/`) search over units, ability names, keywords, enhancements, lores, rules.
  - Light/dark theme (system default + toggle), responsive down to 375px wide.
  - PWA: manifest + service worker (`public/sw.js`); visited pages work offline.
- **List builder engine** (`packages/roster`): builds and checks rosters from the
  BattleScribe data generically (see "Phase 2 engine" below).
- **List builder screens** (see "Phase 2 builder UI" below): My lists, New list, list editor.
- **Play mode** (`/play`): see "Phase 5 play mode" below.
- 104 tests pass, typecheck is clean (packages + web), Prettier is clean, production build passes
  (3,410 pages, including the `/data/*` JSON files).
- Checked in the browser pane: home, Stormcast faction page, Gardus and Vanguard-Raptors
  warscrolls, tooltips (hover + tap), search, light theme at phone width, rules, RoR, manifestation.
  Builder (dev and production server): created a Stormcast list, picked tactic cards and a
  formation, a Regiment with Knight-Questor (General, heroic trait) + Reclusians (Reinforced: ×6,
  280 pts), a Regiment of Renown, a second regiment (a second General and a second heroic trait
  are correctly blocked), undo, reload (autosave), warscroll preview, phone width (no overflow).

### Not done / not verified

- Offline mode wasn't tested by actually going offline (service worker registers and activates).
- Swapping lists (session 9): the QR code wasn't scanned with a real phone camera (a ~990
  character link was drawn the same way and decoded with jsQR in Node); "Send…" doesn't show in
  the browser pane (no Web Share API there); `npm run build` / the Pages export weren't run
  (dev server, typecheck and tests only).
- Builder: "Copy as text" and "Share link" were checked by stubbing the clipboard in the pane.
  Back up / Restore (file download, file picker) and the browser's print dialog weren't clicked;
  the backup logic has tests. Import was only checked against a list _written_ in the official
  app's layout, not one exported from the app (see Next steps 1).
- Builder: built by hand in the UI: Stormcast, Kruleboyz Big Waaagh!, Beasts of Chaos (Legends),
  Bonesplitterz, Throngankor Alliance (AoR). Other armies are covered by the engine tests and an
  all-army picker sweep.
- GitHub Pages: CI and the deploy pass (last on `3a02cf9`). On the live site the service worker
  activates and precaches the main pages, and the data files, search index and prefetch files
  load (no failed requests). The builder was clicked through on a local copy of the export, not
  on the live site. (Locally, the browser pane sometimes refuses to register service workers on
  localhost; that's the pane, not the app.)

### Phase 5 play mode, slice 2b: the Opponent tab (session 10)

- `buildOpponentIndex` (`lib/play/abilities.ts`): their list's play index without core/season
  sections, unit ids prefixed `opp:`. Loaded by `useOpponentIndex` in `GameScreen.tsx`, rebuilt
  when their list changes mid-game.
- `Opponent` component (`GameScreen.tsx`): tab only when `setup.opponentList` is set, with a
  count badge; views This phase / Army rules / Units. `SectionList` got `readOnly` (plain
  `AbilityCard`s) and `startClosed`; the unit rows moved to `UnitSections` (shared with your
  Units tab; `showPicks` adds enhancements to the subtitle).
- Score (`Score.tsx`): `TacticList` per side; `tactic` events have an optional `side`,
  stored under `tacticKey()` (`opp:` prefix for theirs).

### Phase 5 play mode, slice 2a: swapping lists (session 9)

- `components/ShareSheet.tsx`: QR code (`uqr`, drawn as an SVG path), "Send…" (Web Share API,
  only where the browser has it), Copy link; a warning on localhost (another phone can't open
  it). Used by the list editor's **Share** button (was "Share link"), New game's "Show my list to
  them" and the game's "Show my list".
- `lib/play/lists.ts`: `snapshotRoster` (list -> game snapshot, with its share code),
  `snapshotCode`, `snapshotText` (pasted text; refuses a list with no matching unit),
  `readPasted` (link or text). `share.ts`: `linkFor`, `codeFromLink`.
- `components/play/OpponentList.tsx`: the opponent's list picker (paste a link or text, or pick
  one of your lists; shows it with Remove). On New game and in the game's Units tab ("Swap
  lists" box). The game's setup is now state (`Game`), saved with the events.
- Import page, share link: "Use as my opponent's list" -> "In a new game"
  (`/play/new#opponent=<code>`, read and cleared on load) or "In my game with …" for each game
  in progress; "Save to my lists" is now secondary. `/play` shows "vs Name (Army)".

### Phase 5 play mode (`apps/web`, slice 1)

Design: `docs/PLAY.md`. Everything is free; nothing is behind a paywall (user, 2026-12-05).

- Routes: `/play` (games on this device, in progress first, score, delete), `/play/new`
  (pick a saved list, `?list=` preselects; opponent's name; "opponent has more auxiliary units"
  = +1 CP a round), `/play/game?id=` (the game). "Play" links in the nav, on each My lists card
  and in the list editor header.
- `src/lib/play/`: `types.ts` (setup, events, saved game), `snapshot.ts` (the evaluated roster
  copied into plain data when the game starts: units with force, General, picks; army picks;
  Regiments of Renown), `abilities.ts` (`buildPlayIndex`: sections core / battle traits / each
  army pick / RoR / each unit with its enhancements / summonable manifestations; each ability's
  phase slots, player you/enemy/any, reaction, passive, limit, CP cost), `game.ts` (event fold
  `replay`, `nextStep`, `roundCp`, `isUsed`), `store.ts` (IndexedDB `games`).
- `src/lib/idb.ts`: one shared IndexedDB opener (`realmforge`, version 2, stores `lists` and
  `games`); the builder store uses it too. Upgrading from version 1 keeps saved lists.
- Game screen (`components/play/GameScreen.tsx`, `Score.tsx`): sticky status bar (round, whose
  turn, CP −/+, phase strip; tap a phase to look ahead without using anything), tabs Now /
  Reactions & any time / Passives / Units / Score, bottom bar (undo, redo, score, Next). Use
  buttons record a use (and pay CP); once-per-phase/turn/round/battle limits come back by
  themselves. Round start dialog: who goes first, underdog (suggested from the score), CP for the
  round. End-of-turn phase shows the VP counters. Units tab: each unit and manifestation shows
  its Move; tap it to open its warscroll in a side sheet (`WarscrollSheet`, shared with the
  builder's preview); unit sections in Now / Reactions / Passives have a "Warscroll" button too.
  Mark destroyed (hides its abilities), manifestations on/off the battlefield, "show core rules"
  toggle. Undo/redo with
  Ctrl+Z / Ctrl+Y; autosaved on every change; screen kept awake (Wake Lock) while the game is
  open; `/play`, `/play/new`, `/play/game` are precached by the service worker (`realmforge-v5`).
- Tests: `apps/web/test/play.test.ts` (snapshot of a Stormcast list, phase/player filtering,
  reaction triggers, an all-army sweep that every ability lands somewhere, game state: stepping,
  CP, limit resets, VP, end).
- Checked in the browser pane (dev server, phone width 375 and desktop 1280): started a game
  from the "Drag Test" Stormcast list against "Sam"; deployment abilities, round dialog (4 CP),
  enemy hero phase (Rally, Magical Intervention, Unbind), Rally paid 1 CP, undo/redo restored
  it, enemy movement/shooting/charge/combat/end reactions, your hero phase, look-ahead hides Use
  buttons, mark destroyed hides the unit's abilities (and undo brings them back), VP 2 : 1 shows
  on `/play` after reload. Not checked: battle tactic toggles in the UI (that list had no
  tactic cards; covered by tests), manifestations toggle (no lore in that list), ending a game
  in the UI (covered by tests), offline.
- Abilities nobody can use are hidden: `friendlyNeeds` reads the keywords after the first
  "friendly" in an ability's Declare (or Used By), e.g. Unbind needs a WIZARD, Banish a WIZARD
  or PRIEST; `canUse` checks them against the warscroll keywords of the units still on the
  battlefield (so they go when your last Wizard is marked destroyed). The Units tab lists what's
  hidden. Checked on "Drag Test": Magical Intervention, Unbind, Banish, Sacred Rites hidden.
- Known limits: reaction phases
  come from keyword heuristics (`TRIGGERS` in `abilities.ts`); battle tactic VP are added by
  hand; the opponent's abilities aren't there (slice 2); the Next.js dev badge covers the undo
  button in dev only.

### Phase 2 engine (`packages/roster`)

- `model.ts`: the saved roster (plain JSON: forces -> selections by entry id, number). No derived
  data is stored; everything is recomputed, so lists survive data updates.
- `catalog.ts`: definition lookups (root entries per catalogue incl. imported roots, children of
  an entry through groups, child forces). Cached so object identity is stable.
- `engine.ts` (`Evaluator`): node tree + modifier/condition evaluation in passes until stable
  (hidden, categories incl. set-primary, costs, constraint values, error/warning messages,
  `affects=self.entries...` modifiers from other selections, `scope=root-entry` modifiers,
  repeats, local condition groups). About 1 ms for a typical list.
- `check.ts`: `Checker` (constraints on entries, groups, forces, force categories, child
  forces, cost limits -> readable `Issue`s) and `choices()` ("what can I add here", with
  "limit reached" reasons; fixed-count models/weapons are not offered).
- `edit.ts`: immutable edits (`createRoster`, `addForce`, `addSelection`, `remove`,
  `setNumber`, `moveSelection`, `rename`) that run `normalize`: fills models/weapons from
  parent-scoped min constraints (and doubles them for Reinforced), group defaults, a first option
  for pick-one loadout slots, mandatory force entries (Battle Tactic Cards), RoR units.
- Browser data: `npm run data:build` writes `generated/roster/`: `gamesystem.json` plus one
  self-contained bundle per army (and one for Regiments of Renown), named by catalogue id,
  ~130 KB gzipped each. Load: `hydrateFile` each file -> `new Dataset(gs, [army, ror?])` ->
  `new Catalog(ds)`. `index.json` has the game system and RoR catalogue ids.
- Verified by tests (`packages/roster/test`): a legal Stormcast list with 0 errors, Reinforced,
  leader options (Knight-Questor -> Gryph-hounds, Questor Soulsworn, Ruination Chamber units),
  regiment size (leader + 3, or + 4 with the General), one General, each enhancement type once
  per army, points limit, faction terrain, RoR availability by alliance + auto-added units, the
  Big Waaagh! AoR rule, missing entries, normalize is idempotent, every faction/AoR can start a
  regiment, bundles give identical results to the full data.

### Phase 2 builder UI (`apps/web`)

- Routes: `/lists` (My lists: open, duplicate, delete), `/lists/new` (armies by alliance with
  AoRs nested, Legends toggle, battle pack (newest by default), points 1000/1500/2000/custom),
  `/lists/edit?id=<list id>` (one static page; the id is read on the client).
- Data routes (`force-static`, prebuilt): `/data/roster/<file>.json` (engine bundles + index),
  `/data/army/<slug>.json` (display data for the warscroll preview and option details),
  `/data/core.json` (tactic cards, universal lores, Regiments of Renown), `/data/unit-index.json`
  (`{ armies: entry id -> army slug, casters: entry id -> { wizard?, priest? } }`). All of
  these URLs carry `?v=<manifest.generatedAt>`.
- Unit pickers show "Wizard n" (blue) / "Priest n" (yellow) badges from the warscroll keyword
  (`CasterBadges.tsx`, `PickerItem.badges`). It's the warscroll's level, so a list row doesn't
  show it (an enhancement could change it).
- Option details (`lib/builder/details.ts`, `components/builder/DetailsSheet.tsx`): an index
  from entry id to formation / lore / enhancement / tactic card / Regiment of Renown, built from
  the army file (+ the parent faction's for an AoR) and `core.json`. Options with details get an
  (i) button (that option alone) and groups a "Compare all" link (every option in the group);
  both open a side sheet with the rules and a Choose / Remove button (`useChoice` in
  `Options.tsx`, shared with the option buttons). Choosing closes the sheet when it shows one
  option or the slot takes one; comparing tactic cards keeps it open. Manifestation lores show
  each manifestation's warscroll; the RoR picker has "Details" (that regiment alone).
- `src/lib/builder/`: `catalog.ts` (fetch + hydrate + `Catalog`, cached per army),
  `store.ts` (IndexedDB `realmforge` / `lists`), `view.ts` (evaluation -> army options,
  forces, rows, issues placed on rows, addable forces), `text.ts` (text export in the official
  app's layout), `import.ts` (`parseList` -> `resolveArmy` -> `buildRoster`: text back into a
  roster through the engine, with unmatched lines and changed points reported), `share.ts`
  (roster packed as entry ids + counts, deflate-raw, base64url, in `/lists/import#1.<code>`),
  `backup.ts` (all lists as one JSON file; restore adds new lists and replaces older copies),
  `history.ts` (undo/redo), `saved.ts` (saved record + summary), `types.ts`.
- Import/export screens: editor header "Copy as text" / "Share link" / "Print";
  `/lists/import` (paste text: army and battle pack found from the text, overridable; or a
  share link: preview + "Save to my lists"); `/lists/print?id=` (list, then the rules of every
  formation, lore, tactic card and enhancement picked; light colours and no site chrome when
  printed); My lists: "Import" and a Backups box (back up all / restore from a file).
- `src/components/builder/`: `NewList`, `MyLists`, `ListEditor` (header with name, points
  bar, limit, legal/problems, undo/redo, copy as text; Army card; force cards; add Regiment /
  Auxiliary / Regiment of Renown; problems panel that jumps to the row), `Options` (choices per
  unit and per model, grouped; pick-one groups are radios that swap; counters only where the
  data allows several), `Picker` (searchable grouped dialog), `WarscrollPreview` (side sheet).
- Moving units (`components/builder/Move.tsx`): each unit in a Regiment or Auxiliary card has a
  grip. Drag it (pointer events: mouse, pen, touch) onto another card, or click / tap / Enter it
  for a "Move to…" list. While dragging, cards the unit can go to get an outline, the others
  fade, and a label at the pointer says where it would go or why not ("Regiment is full (4
  units)", "Its leader can't take this unit", "Choose its leader first"). Escape cancels; the
  page scrolls near the top/bottom edge. Targets come from the engine's `moveTargets`; the move
  is `moveSelection` (one undo step), then the row is scrolled to and flashed. Units of a
  Regiment of Renown don't move.
- Editing: every change is one undo step (Ctrl+Z, Ctrl+Shift+Z / Ctrl+Y), autosaved 300 ms
  later. New units open their options. Hidden from the Army card: upstream "Reference" entries
  (battle trait printouts) and display-only "Configuration" toggles; "Allow Legends" is a
  checkbox.
- Engine additions for the UI: `forceChoices()` (child forces that can be added, with their
  catalogue and "limit reached"), `swapSelection()` (replace in one step, no refill in
  between), `Choice.blockedBy` ('entry' or 'group'); `isFixed` and `displayName` exported.

## Next steps

0. **Fury follow-ups**: Eruption of Fury is an Attack/Fight ability at the end of a turn, so
   reactions to Attack/Fight abilities (All-out Attack/Defence...) could also be offered then
   (not done: it would add them to every end of turn); the importer didn't match "Fellwater Troggoths (Scourge of Aqshy)" / "Sunsteala Wheelas
   (Scourge of Aqshy)" (check why); try a faction rage ability's buttons in the UI.
1. **Play mode**: slice 3 (`docs/PLAY.md`: wounds, ritual points, manifestations, per-ability
   phase override, faction trackers). Slice 2 follow-ups: scan the QR code with a real phone off
   the live site; try the Opponent tab with a big real list (formation, lores, enhancements,
   manifestations); maybe tick "more auxiliary units" from both lists automatically. The
   importer didn't take "Lord-Celestant (General)" (a "(General)" suffix on a unit line). Small slice 1
   follow-ups: try a list with tactic cards and a manifestation lore in the UI,
   try it on a real phone (Wake Lock, touch).
2. Import/export follow-ups: check the text layout against a real export from the official app
   (Auxiliary units, Regiments of Renown and weapon options weren't in the sample we had; the
   importer is lenient, but our export of those sections is a guess); New Recruit's own text
   formats aren't parsed specially (simple ones may work by name).
3. Builder polish: folders/tags on My lists, change the battle pack of an existing list.
   Drag-and-drop with a real finger on a phone wasn't tried (the pane only sends mouse events;
   the code path is the same pointer events). Option details could also cover
   Slaves to Darkness marks/wargear and weapon loadouts (today: the unit's warscroll preview).
4. More armies by hand: done for Big Waaagh!, Beasts of Chaos, Bonesplitterz, Throngankor
   Alliance (2026-12-04). Worth trying next: Slaves to Darkness (marks, wargear), Soulblight
   (Legions of Nagash imports), a Regiment of Renown in each, Auxiliary units, Gotrek.
   The "can't be taken here" message for a hidden pick is generic; it could say why.
5. Rest of Phase 1: "Download everything for offline" button: precache all pages (or the army
   JSON + a client-rendered fallback) for use at events with no signal.

## Open questions / known issues

- Warscroll pages show the **base** points from the faction's entry link; battle-pack points
  modifiers aren't applied there. The builder's engine does apply them (e.g. a Gloomspite shaman
  is 230 on the warscroll, 250 in a 2026-27 list), so the two can differ. Seasonal variants are separate units flagged
  `conditional`.
- `conditional: true` means "hidden by default upstream"; it doesn't say _when_ it's shown.
  The roster engine evaluates it (e.g. Relics of Sigmaron are visible in GHB 2025-26).
- Which factions may take each Regiment of Renown: the engine knows (a candidate force with the
  RoR catalogue under the army's force); the rules browser doesn't show it yet.
- Some engine semantics were inferred, not documented upstream (see DECISIONS.md): evaluation
  order, roster-scope counting across child forces, group conditions evaluated from the owning
  selection. They give the expected results on everything tested so far; if a list disagrees
  with New Recruit, check those first.
- Path to Glory battle packs aren't supported by the builder (their catalogues are left out of
  the bundles).
- Builder: units inside a Regiment of Renown show no points (the RoR's cost is on the force).
- Builder: Regiment of Renown points in the picker come from the display data (`core.json`) by
  name, not from the engine.
- Builder: the warscroll preview only finds units that are in an army file
  (`unit-index.json`); RoR-only units (in `core.units`) have no preview button.
- Dev server: the first burst of requests to the `/data/*` routes after a restart can 500 once
  (a Next dev race while generating static params). The builder's `fetchJson` retries, so it
  only shows as console errors. Production is prebuilt.
- Armies in no battle pack (Beastclaw Alfrostun, Matriarch's Mob, Stomper Tribe) can't make a
  list; New list says so. They're Path to Glory only upstream.
- After `npm run data:build`, restart the dev server: `lib/data.ts` caches generated files per
  process.
- 18 faction heroes have no regiment options extracted (Anvil of Apotheosis custom heroes,
  some Legends, Gotrek/Shadow Queen/Lorai). Their options are in hidden rule text (`notes`).
- Unit `notes` (hidden upstream rules, e.g. Anvil of Apotheosis options) are shown under "Notes"
  on the warscroll as-is.
- 83 upstream texts have unbalanced `**`/`^^` markup; the parser drops the stray markers, so a
  few keywords in those texts render as plain text.
- `core.keywordAbilities` has two "Activate Place of Power" variants with the same name.
- Core abilities follow the 2026-27 Commands/Magic rules only. Older battle packs (GHB 2024-25,
  2025-26) may have had different command wording (e.g. All-out Attack's save penalty); not
  tracked. When a new handbook or rules update lands, re-check `src/core-abilities.ts`.
- The upstream repo has no licence file. Ask the maintainers before any commercial use.
- Test lists from 2026-12-04 (a Kruleboyz Big Waaagh!, Beasts of Chaos, Bonesplitterz, an
  empty Beastclaw Alfrostun list from before the battle-pack fix, Throngankor Alliance) are
  saved in the same IndexedDB. Harmless; delete them if you like.
- Test lists "Spider Test" (import checks) are saved in the browser pane's IndexedDB for
  localhost:3000. Harmless; delete them if you like.
- The test lists "Decisive Lord-Veritant" and "Battle View Test" (2026-12-05) were created on sigdex.io in the in-app browser
  during research (stored only in that browser's local storage). Harmless; delete them if you like.

## Session log

### 2026-12-08: Session 12 (prayers with no Priest)

- Reported: prayers showed for a list with no Priest. Your own tabs already hid them (`canUse`),
  but the Opponent tab's **Army rules** listed every picked lore unfiltered. It now hides what no
  unit of theirs left on the battlefield can use (prayers with no Priest, spells with no Wizard).
- A keyword an enhancement gives (Sons of Behemat Glowy Lantern: Wizard or Priest) now goes to its
  bearer only, not every unit, so prayers leave once the bearer is destroyed.
- A faction name we don't know in front of a known keyword (Lofnir Drothkeepers' "Drothkeepers
  Priest", "Fyreslayers Priest": the army was renamed upstream) now still needs a Priest
  (`knownTail`); before, the unknown name switched the check off.
- Tests: no army's prayer lore shows without a Priest (all armies); Glowy Lantern bearer only.
  110 pass. Checked in the preview with a priest-less Stormcast list on both sides.

### 2026-12-06: Session 11 (play mode header on phones)

- The play screen's tab bar (Now, Reactions & any time, Passives, Units, Opponent, Score) now sits inside
  the sticky header (`StatusBar` takes it as `children`), so it stays on screen while scrolling.
- The fury row is one line: Fury, Rage and the opponent's fury as three equal columns, label above
  each counter, so a long opponent name truncates instead of wrapping onto a second line.
- Rebased onto session 10 (the Opponent tab moved into the sticky header too).
- Checked at 375px in the preview. Committed and pushed.

### 2026-12-05: Session 10 (Opponent tab, both sides' battle tactics)

- The user asked for steps 3–4 (their army in play mode, their abilities by phase, scoring both
  sides) without cluttering the play screen: everything of theirs is on one Opponent tab with a
  count badge (DECISIONS).
- Tests: 108 pass (opponent index: no core, `opp:` ids; tactics per side), typecheck clean.
  Checked in the browser pane (dev, desktop and 375px) with a Skaven vs Stormcast game: no tab
  without their list; tab + badge after pasting it; deployment 1, my hero phase 0, my combat
  phase 3 (Lord-Celestant's reaction, Hold the Shieldwall ×2), 2 after marking their
  Lord-Celestant destroyed (my units untouched); their warscroll opens; Army rules folded;
  their tactics on Score, "Done · R1" and the destroyed unit survive a reload; the end-of-turn
  reminder shows their tactics only at the end of their turn.

### 2026-12-05: Session 9 (swapping lists: QR code, opponent's list in a game)

- Pulled the laptop's commits (play mode, fury, drag-and-drop); `npm run data:build` was needed
  before the tests (schema changes).
- The user asked how to make sharing a list with the other player and seeing it in play mode
  easier; agreed steps 1–2 (QR code + share menu; the opponent's list stored in the game).
  Steps 3–4 (Opponent tab, their abilities by phase, scoring both sides) are slice 2b.
- Built: share sheet with QR code (`uqr@0.1.3` dependency), opponent's list on New game, in
  the game's Units tab and from a share link ("Use as my opponent's list"). See "Phase 5 play
  mode, slice 2a" above and DECISIONS.
- Tests: 106 pass (share-link parsing, QR size of a 2,000-point list), typecheck clean.
  Checked in the browser pane (dev): Share sheet (desktop and 375px), pasted text as opponent's
  list (with left-out units; refused when nothing matches), start a game with it, share link ->
  "In a new game" and "In my game with …" (replaces), Remove mid-game survives a reload.

### 2026-12-05: Session 8 (Ignite Fury, reactions by phase)

- Activate Place of Power (2026-27 version, with Ignite Fury) added to the season rules (the
  upstream copies are the older Ghyran versions; DATA.md). Play mode: "Ignite Fury" (+2 rage
  dice, +2 fury) and "Other / rolled 1" buttons, once per turn (army), needs a Hero.
- The user saw All-out Attack/Defence in the charge phase. Their phase slots were right
  (shooting/combat); the "Reactions & any time" tab listed every reaction of the game whatever
  the phase. It now lists only this phase's reactions (plus ones whose trigger we can't place,
  and "any time" abilities), with a "Show reactions for every phase" checkbox.
- Tests: 104 pass, typecheck clean. Checked in the browser pane: Ignite Fury 0/0 → 2/2 and Used;
  opponent's charge phase Reactions tab is empty, the checkbox shows All-out, combat shows them.
- Seen once, not reproduced: 5 "Next" steps in a game were missing after the dev server was
  restarted (saves worked on every try afterwards, including a reload).

### 2026-12-05: Session 7 (fury and rage dice, GHB 2026-27)

- The user pointed out the handbook's fury mechanic. Upstream has ~107 faction abilities that use
  rage dice / fury level but not the rules themselves (DATA.md). Added them by hand from
  Wahapedia's handbook page (user: identical to the printed book): Raising the Heat, Simmering
  Rage, Eruption of Fury, Fight Through the Pain, plus notes on fury level and rage dice
  (`core-abilities.ts`, group `season`; schema: `CoreAbility.group` + `season`, notes `group`).
- Rules page: "Fury & Rage" section. Bold glossary terms get tooltips (`RichText`), so
  **rage dice** / **fury level** in faction rules explain themselves. Search lists them as
  "Season rule".
- Play mode (GHB 2026-27 lists only): Fury / Rage / opponent fury steppers in the status bar;
  Raising the Heat buttons (attacker/defender); rage dice = fury level at each round start;
  "Use with N rage" buttons on Eruption of Fury, Fight Through the Pain (lowers fury) and faction
  abilities that spend rage dice (`rageUseOf`), with the opponent's fury catching up when the
  ability says so. All undoable.
- Tests: 104 pass (season rules, rage cost parsing incl. an all-army check, fury/rage state).
  Typecheck clean. Checked in the browser pane (dev, desktop + 375px): rules section and tooltip,
  a GHB 2026-27 Gloomspite game: defender → fury 2/1, round 1 → 2 rage, Eruption with 2 rage →
  0 and Used, undo, Fight Through the Pain with 2 → fury 0. Not checked in the UI: a faction
  ability's rage button (the importer dropped the "(Scourge of Aqshy)" units I tried; parsing is
  covered by tests).
- Not done: Activate Place of Power / Ignite Fury (not checked against the handbook).

### 2026-12-05: Session 6 (play mode: warscrolls and Move)

- Play sections for units and manifestations carry their warscroll (`warscroll`) and its page
  (`href`: `/army/<slug>/unit/<unit>` or `/rules/unit/<slug>`), from the army files the game
  already loads.
- Units tab: a Move badge on each unit and manifestation; tapping the row opens the warscroll in
  a side sheet. A "Warscroll" button on unit section headers in the other tabs.
- `WarscrollPreview` split: `WarscrollSheet` (the dialog shell) is reused by play mode;
  `WarscrollBody`'s link is optional.
- Checked in the browser pane (dev, desktop and 375px): imported the Gloomspite sample, started a
  game, Move on all units and the Malevolent Moon, sheet from the Units tab and from a Passives
  header. 100 tests, typecheck clean. Committed and pushed.

### 2026-12-05: Session 5 (play mode slice 1)

- Built `/play`, `/play/new`, `/play/game` and `src/lib/play/` (see "Phase 5 play mode").
- Shared IndexedDB opener `src/lib/idb.ts` (version 2, `games` store added).
- Timing parser: "End of (the final) battle round", "Start of battle", "CombatPhase" (no
  space), reactions without "Reaction:" that start with "Opponent declared" (DATA.md).
- Header: Factions link hidden below `sm` (the logo already goes home) so Play fits at 375px.
- `AbilityCard` gained `footer` and `muted` props.
- Abilities whose Declare needs a keyword no unit in the list has (Unbind with no Wizard) are
  hidden from every tab, per the user ("make the phases as clean as possible").
- 100 tests, typecheck and Prettier clean. Committed and pushed.

### 2026-12-05: Session 4 (drag-and-drop between regiments)

- Engine: `moveTargets(cat, roster, id)` in `edit.ts`: the forces a unit could move to, with
  the reason when blocked, judged as if the unit had already left (DECISIONS.md).
- Web: `Move.tsx` (`MoveProvider`, `MoveGrip`, `useMove`); `ListEditor` wraps the force cards,
  marks them `data-drop-force`, shows grips on unit rows, styles cards while dragging.
- Tests: 87 (move targets: leader-disallowed, leaderless and full regiments left out or
  blocked, Auxiliary allowed, a hero can lead an empty regiment; the move itself).
- Checked in the app (dev server, imported Stormcast list): dragged Vindictors into Auxiliary
  Units (points per card update, row flashes); a drop on a full regiment does nothing; card
  outlines and the pointer label mid-drag; Escape cancels; Ctrl+Z undoes; the "Move to…" list
  at 375 px with reasons, tapping a target moves the unit; no horizontal overflow.
- The test list "Drag Test" is saved in the browser pane's IndexedDB for localhost:3000.

### 2026-11-30: Session 1 (research + Phase 0)

- Explored sigdex.io (lists, warscrolls, damage calculator, battle view, rules browser, score
  tracker, settings) and wrote the phased roadmap (`ROADMAP.md`).
- Set up the npm-workspaces monorepo, TS/Prettier/Vitest, CI workflow, `data-source.json`
  pin + `scripts/fetch-data.mjs`.
- Wrote `packages/bsdata`: full-fidelity BattleScribe XML parser (`parse.ts`), typed model
  (`types.ts`), `Dataset` with BattleScribe-style id scoping and entry-link resolution.
- Wrote `packages/aos-data`: zod schema, timing parser, rich-text helpers, unit/army extractors,
  build script. Handled `importRootEntries` (Big Waaagh!, Legions of Nagash, Duardin Ascendant
  AoRs) and flagged seasonal enhancement tables as conditional.
- Wrote handoff docs: `CLAUDE.md`, `docs/DECISIONS.md`, `docs/DATA.md`, this file.
- Committed as `9ccd44c`.

### 2026-11-30: Session 1, continued (rest of Phase 0)

- `extract/core.ts` → `core.json`: battle packs, keyword abilities, glossary, battle tactic
  cards, universal manifestation lores, Regiments of Renown (+ warscrolls for RoR-only units).
- `extract/regiments.ts`: regiment options per leader from the Regimental Option/Hero category
  modifiers, with 0-N limits.
- `src/diff.ts` + `src/diff-cli.ts` (`npm run data:diff`): change report between two upstream
  commits using git worktrees.
- Schema version bumped to 2 (`Core`, `RegimentOption`, `Unit.regimentOptions`).
- Tests: 36 (added core, regiment options, diff).
- Found that the universal core abilities (Rally etc.) aren't in the upstream data; recorded in
  DATA.md and DECISIONS.md.

### 2026-11-30: Session 1, continued (Phase 1)

- Committed Phase 0 as `add7b9d`.
- Created `apps/web` (Next.js 16.4, React 19.3, Tailwind 4.3, Radix tooltip/dialog, MiniSearch):
  layout with header/search/theme toggle, home, faction, warscroll (shared `Warscroll` component),
  rules, Regiments of Renown and core-unit pages, static search index route, manifest + service
  worker, not-found page.
- Data fixes found while building the UI: weapon ability names had markup
  ("Anti-**^^Hero^^**"); non-breaking hyphens normalised in `@aos/bsdata`; `parseRichText` now
  handles keywords inside bold and drops unbalanced markers.
- Root scripts `dev`/`build`/`start`; CI builds the web app; `.claude/launch.json` for the
  preview pane.
- Committed as `481e486`.

### 2026-11-30: Session 1, continued (Phase 2: legality engine)

- Studied the roster encoding: nested forces (battle pack -> Regiment / Auxiliary Units / one
  force per Regiment of Renown with its own catalogue), leader-driven regiment options,
  enhancements as groups under each hero, battle tactic cards as a mandatory root entry.
- `@aos/bsdata`: `Dataset` no longer imports `node:fs` (`loadDataset` moved to
  `@aos/bsdata/node`), so it runs in the browser. Fixed a parser bug: `<repeat repeats="N">`
  lost its `repeats` attribute (it clashed with the `<repeats>` container name), so every
  "+N per X" modifier applied 0 times. Added `stripForEngine`, `compactFile`/`hydrateFile`,
  `bundleCatalogue` and `shape.ts` (container tables shared by the parser and hydrate).
- New `packages/roster` (engine, checker, choices, edits, normalize) with 14 integration tests.
- `data:build` now writes `generated/roster/` (engine bundles).
- Not done: builder UI, storage, import/export.

### 2026-11-30: Session 1, continued (Phase 2: builder screens)

- `index.json` now lists battle packs (GHB 2024-25, 2025-26, 2026-27; Path to Glory left out)
  and the child forces that use the Regiments of Renown catalogue (`RosterIndex` in the schema).
- Web app: data routes, `lib/builder/*`, `components/builder/*`, `/lists`, `/lists/new`,
  `/lists/edit`; "Lists" in the header; service worker v2 precaches the list pages and matches
  the editor without its query string when offline.
- Engine: `forceChoices`, `swapSelection`, `Choice.blockedBy`; `newId` works without
  `crypto.randomUUID` (plain http on a LAN address).
- Fixes found in the browser: Regiment wasn't offered (the raw RoR catalogue mentions its id in
  profile modifiers; detection now uses the engine bundle); New Recruit's own UI help text shown
  as an error (dropped); display-only toggles offered as army options (hidden); heroic traits
  and formations not swappable (the one-per-army limit is on an outer group); header overflow at
  375 px.
- Tests: 65 (forceChoices, swapSelection/blockedBy, view model + text export on the bundles).

### 2026-12-04: Session 3 (lists for more armies in the UI)

Built 2,000-pt lists by hand in the dev server for a Big Waaagh! army, a Legends army (Beasts
of Chaos), Bonesplitterz and an Army of Renown (Throngankor Alliance), and fixed what broke:

- **Big Waaagh! "equal Ironjawz and Kruleboyz regiments" was always an error.** The data counts
  with `localConditionGroup type="always"` + negative `repeats` (a weighted sum); the engine
  now supports it (`repeatTimes`, applied when the total isn't 0).
- **Category limits weren't checked** ("Headstompa", "Stormcast Exemplar", "Legion
  Subcommander"... ~110 categories with max 0 per force unless a given leader leads it). Added
  `Catalog.limitedCategories`, `Evaluator.categoryLimits`, `Checker.checkLimitedCategories`
  ("<Category>: this regiment's leader doesn't allow one.").
- **The picker offered units that then errored**: a 5th unit in a full Regiment, and units
  whose category limit is reached. `choices()` now blocks them ("Regiment is full (4 units)",
  "Not allowed with this leader"). The importer still adds them (so the error shows).
- **Murknob with Belcha-banna under a Killaboss on Vulcha (and a Snarlboss in Droggz's Gitmob)
  weren't offered, and a balanced Big Waaagh! list still errored**: own-modifier order. A
  selection's category modifiers now run before its other modifiers. An all-army sweep found
  119 newly offered choices, all consistent with the warscrolls, and no picker-offered unit
  that then errors (except the Meatfist Grell quirk in DATA.md).
- **Legends armies had an empty leader picker**: the list is created with "Allow Legends"
  ticked (`lib/builder/legends.ts`, also used by the importer).
- **Armies of Renown in no battle pack produced dead lists** (Beastclaw Alfrostun, Matriarch's
  Mob, Stomper Tribe: Path to Glory only; three Khazalite AoRs are 2026-27 only). The build
  writes `battlePacksByArmy`; New list offers only those packs and says when there are none.
- **A pick that became illegal couldn't be removed** (an Arkanaut Admiral's General once High
  Kyng Valankrom, a WARMASTER, joined: the General toggle vanished). The options panel shows
  such picks as red "Can't be taken here · click to remove" buttons.
- **Dev-only 500s on first `/data/*` requests** made a list fail to open; `fetchJson` retries
  5xx twice.
- Tests: 86 (Big Waaagh! balance with 2+2 leaders, Legion Subcommander, regiment size in the
  picker, the two "hidden unless" heroes, battle packs per army, Allow Legends). Typecheck clean.
- Legal lists checked in the UI: Kruleboyz Big Waaagh! (2 Ironjawz + 2 Kruleboyz regiments),
  Beasts of Chaos, Bonesplitterz, Throngankor Alliance (Kharadron + Fyreslayer + Valankrom
  regiments, 1,940 pts, Valankrom as General).

### 2026-12-02: Session 2, continued (import/export)

- Text format from a real official-app export found online (see DATA.md); "Copy as text" now
  writes that layout, footer "Created with Realmforge" (never the official app's footer).
- Importer: lines recognised by shape (lore / tactics / terrain lines, section headings, units
  with "(points)", indented lines under a unit) and placed by name through `choices()`. Units the
  builder adds by itself (AoR named characters, companions) and picks the data makes for you
  are claimed instead of added twice; "Allow Legends" is ticked if a unit needs it; written
  points are compared with today's.
- Share links (`share.ts`), backups (`backup.ts`), print view, Import page, My lists buttons;
  service worker precaches `/lists/import` and `/lists/print` (cache v4).
- Tests: 82. Text and share-link round trips in all 101 armies (longest link < 1,000 chars), an
  app-style Gloomspite list (no faction line, curly quotes) imports with nothing unmatched and a
  points change reported, unknown names are reported, backups.
- Checked in the app (dev server): pasted a Gloomspite list -> army/pack detected -> imported
  with the points-changed report -> legal 830 pts list; Share link -> opened -> Save; Copy as
  text output; print view; editor header at 375 px. Not clicked: Back up / Restore (file
  download and file picker), the browser's print dialog.
- Committed as `3a02cf9` (2026-12-03); CI and the Pages deploy passed.

### 2026-12-02: Session 2, continued ((i) shows one option)

- The user found (i) and "Compare all" redundant: (i) opened the whole group scrolled to the
  option. Now (i) (and the RoR picker's "Details") shows only that option, "Compare all" the
  group; choosing from a one-option sheet closes it. Checked in the app (Kill-pack (i) ->
  Choose -> sheet closes, formation picked).

### 2026-12-02: Session 2, continued (wizard / priest badges)

- The user asked for wizard / priest indicators with their level in the unit selection list.
  The unit index now carries casters' levels (all 592 WIZARD/PRIEST warscrolls have one) and is
  fetched with `?v=` (its shape changed, so an old cached copy must not be read). Badges in the
  leader / unit picker; checked in the app (Skaven: Grey Seer Wizard 1, Lord Skreech Wizard 2,
  Plague Priest on Plague Furnace Priest 1), 375 px width, warscroll preview still works.
- Seen in `npm run dev` only: the first load of a list can fail with "Couldn't load army data
  (500)" (`SyntaxError: Unexpected end of JSON input` for `/data/roster/<file>.json`) while the
  dev server compiles that route for 3 parallel requests; a reload works. Not seen in
  `npm start` or on Pages (static files). Pre-existing (the 3 parallel fetches are old).

### 2026-12-02: Session 2, continued (option details in the builder)

- The user asked that nothing be picked blind: battle tactic cards, manifestation lores,
  battle formations, artefacts, "anything". Added the details index + sheet (see "Phase 2
  builder UI"): (i) per option, "Compare all" per group, Choose / Remove inside the sheet,
  manifestation warscrolls, RoR "Details" in the picker.
- Data: battle tactic cards now carry `entryIds` (the builder's ids differ from the card
  profile id); the 3 single-unit Regiments of Renown (Mask of the Deceiver, Rogue Engine,
  Cogfort Raiders) are now extracted (84, was 81), so they also appear on the RoR rules page.
- `TacticCard` component shared by the rules page and the sheet; `WarscrollBody` exported from
  `WarscrollPreview`; army/core fetches versioned (`?v=`) in `details.ts`.
- Tests: 72. A sweep over all 101 armies checks every army option, Regiment of Renown and hero
  enhancement has details; only The Iron March's "The Chant of Iron" doesn't (DATA.md).
- Checked in the app (dev server): Skaven list, tactic cards Compare all + Choose, Manifestations
  of Doom (i) with Bell of Doom's warscroll, Choose from the sheet, RoR Details over the picker,
  375 px width. Not clicked: a hero's artefacts/heroic traits (same code; covered by the sweep).

### 2026-12-01: Session 2, continued (two builder bugs from the user)

- Primal Energy lore showed "The Burning Head: choose 1 Burning Breath / Flaming Maw": Flaming
  Maw repeats its min/max pair, and `normalize` (`fillSelection`) used a stale count between
  them (added 2, trimmed to 0, never settled). Fixed: the count is kept current.
- Lord Skreech Verminking couldn't take a Master Moulder: the permission comes through a
  two-step category chain (see DATA.md) and `computeSel` applied outside modifiers before the
  unit's own. Fixed: it re-applies them when the unit's own modifiers add a category one was
  waiting for. A Clawlord still can't take other heroes.
- Tests: 70 (both bugs, on the real bundles; both fail on the old code). Checked in the app:
  Skreech + Master Moulder regiment (430 pts) and Primal Energy with no errors.

### 2026-12-01: Session 2, continued (start script, GitHub, GitHub Pages)

- `Start Realmforge.bat` + `scripts/needs-build.mjs`: double-click to install, fetch data,
  rebuild when stale and start on :3000.
- The repo is on GitHub (`sieg20/Sigmarnuts`, published by the user from GitHub Desktop).
- GitHub Pages: `PAGES_BASE_PATH` switches `next.config.ts` to a static export (`output:
'export'`, `basePath`, `trailingSlash`) in `apps/web/out`; `.github/workflows/pages.yml` takes
  the base path from `actions/configure-pages`. Plain fetches/URLs go through
  `src/lib/base-path.ts` (`withBase`); the service worker works out its base from its own URL.
  `scripts/flatten-export-segments.mjs` fixes 3,200 prefetch files Next 16 writes nested but
  requests dotted. Locally: list builder, warscroll preview, search and navigation all 200s.

### 2026-12-01: Session 2 (Phase 1: core abilities)

- Read the current core rules (Wahapedia in the browser pane; Wahapedia blocks automated
  fetches and the official PDF is over the fetch tool's 10 MB limit) and wrote the 19 universal
  abilities in our own words in `packages/aos-data/src/core-abilities.ts`: Normal Move, Run,
  Retreat, Shoot, Charge, Fight (with pile-in); the 2026-27 commands (Rally, Magical
  Intervention, Redeploy, At the Double, Covering Fire, Counter-charge (2 CP), Forward to
  Victory, All-out Attack, All-out Defence, Power Through); Unbind, Banish Manifestation, Sacred
  Rites; plus notes on command points, using commands, casting and chanting.
- Schema v3: `Core.coreAbilities` (`CoreAbility`, `CoreAbilities`). Rules page has a Core
  Abilities section (first in the nav, anchors `#core-<name>`); search and tooltips include them;
  `AbilityCard` shows "Used by" and an optional note.
- Tests: 68 (core abilities schema, coverage, costs, timings).
