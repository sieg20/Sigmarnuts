# Play mode plan (Phase 5: battle companion)

Planned 2026-12-05. Roadmap items live in `ROADMAP.md` (Phase 5); this file is the design.

## Decisions so far (from the user, 2026-12-05)

- **One phone per player.** Each player runs their own army on their own device. The opponent's
  list is optional (it adds their reactions and lets you score both sides). Two-device sync comes
  later, so nothing in the first version depends on a server.
- **First slice: battle view + game tracker.** Abilities by phase from your list, and a real
  game around them: battle round, whose turn, a Next phase button, command points, victory
  points, once-per limits that reset by themselves. Saved on the device and resumable.
- **Scoring: manual VP first, battleplans later.** Tap to add VP (objectives, battle tactics).
  The upstream data has no battleplans (sigdex has its own); writing them in our own words is a
  later step, like the core abilities.

## What sigdex's battle view does (looked at 2026-12-05)

- Phase tabs: Deploy, Round (start of battle round), Turn (start of turn), Hero, Move, Shoot,
  Charge, Combat, End. Only phases with abilities get a tab.
- Each tab lists ability cards in sections: "Advanced Rules" (core: Sacred Rites, Unbind,
  Banish...), battle traits, formation, then each unit. The card header is the timing, coloured
  by phase ("Your Hero Phase", "Reaction: Opponent declared a SPELL ability").
- "Used" toggle on once-per-battle abilities (manual, no reset).
- Gear on each ability: choose which phases it appears in. Sections can be reordered by drag.
- A "Passives & Reactions" drawer: abilities usable in several phases, always available.
- "Lists & Units": toggle a unit off when it's destroyed; its abilities disappear everywhere.
- Opponent list picker, battleplan picker (random button), deployment overview (drops).
- Faction trackers in a drawer for some armies (e.g. Idoneth tides).
- Settings: e.g. show command abilities. Score tracking is a paid feature.

It's a phase filter, not a game: it doesn't know the round, whose turn it is, CP or score, so
"Your Hero Phase" and "Enemy Hero Phase" abilities show together and "Used" never resets.

## What we do better

- **A real turn structure.** Round 1-5, who goes first each round, then a stepper through the
  phases of each turn. Abilities are filtered by phase **and** by whose turn it is (`timing.player`:
  you / enemy / any), so in the opponent's turn you see only what you can do in it (reactions,
  "enemy movement phase" abilities, Unbind, Counter-charge...).
- **Once-per limits that track themselves.** `timing.frequency` (once per phase / turn / battle
  round / battle) and `timing.army` drive a "used" state that resets at the right moment.
  Used abilities stay visible but greyed, with an undo.
- **Command points.** 4 per battle round, +1 for the underdog, +1 if the opponent has more
  auxiliary units (rules in `core-abilities.ts`); unused CP are lost at the end of the round.
  Using a command ability deducts its cost and marks it used for the phase.
- **Score.** VP per round and running total; battle tactic cards (in our data) shown each turn
  with "achieved" buttons. Free.
- **Units.** Mark destroyed (hides their abilities). Wound tracking later (health and model
  counts are in the data).
- **Undo everything** and resume a game after the phone sleeps or the tab closes.
- **At the table:** screen kept awake (Wake Lock API), big tap targets, works offline,
  tablet layout with the phase list beside the abilities.

## Data we already have

- Abilities with parsed timing (`Timing` in `packages/aos-data/src/schema.ts`): about 6,600
  timed abilities across the armies. Nearly all have a phase or a reaction trigger; abilities
  with no timing are passives. Reactions (~770) have no phase: they go in the reactions drawer
  (or are shown in a phase when the trigger names one, e.g. "declared a SPELL" -> hero phase).
- Core abilities written by us (`core-abilities.ts`): moves, shoot, charge, fight, the 2026-27
  commands with costs, unbind, banish, rites.
- From a saved list: battle traits, formation, spell/prayer/manifestation lores, enhancements,
  battle tactic cards (the builder's details index maps entry ids to them) and each unit's
  warscroll abilities (`unit-index.json` maps entry ids to army files).
- Not in the data: battleplans, faction-specific trackers (tides, blood tithe...), which
  abilities are "Your" vs "Enemy" when the text is vague.

## Design

- **Routes:** `/play` (games in progress and finished, "New game"), `/play/game?id=` (one static
  page, id read on the client, like the list editor). "Play" button on a list in My lists and in
  the editor header.
- **Game model, event log.** A game is its setup (your saved list snapshot, opponent's list
  optional, battle pack) plus an append-only list of events: `roundStarted {first}`,
  `phaseAdvanced`, `abilityUsed {abilityId, unitId}`, `cpChanged`, `vpScored`,
  `tacticAchieved`, `unitDestroyed`... The current state is a pure fold over the events. That
  gives undo for free, a game history to show afterwards, and events are what two phones would
  exchange when sync comes.
- **Ability index for a list** (`lib/play/abilities.ts`): every ability the army can use, with
  its source (core / battle trait / formation / lore / enhancement / unit + which unit), timing
  and a stable key. Pure function over the saved roster + army JSON + core, unit-tested on all
  101 armies (every ability lands in at least one phase, the reactions drawer or passives).
- **Storage:** IndexedDB store `games` beside `lists`; the list is copied into the game so
  editing the list later doesn't change a game in progress.
- **Screen:** top bar with round, whose turn, phase, CP and VP; phase strip (tap to jump, Next
  phase button); ability cards grouped by source, used ones greyed; drawers for reactions and
  passives, units (destroyed toggles), score.

## Slices

1. **Battle view + game tracker** (first): ability index, game model and storage, game screen
   with phase stepper, player filter, once-per tracking, CP, manual VP and battle tactics,
   destroyed units, undo, keep-awake, offline. Start a game from a list.
2. **Opponent's list:** pick one of your lists, paste text or open a share link; their reactions
   in your turn and their phase abilities in theirs, read-only; score both sides.
   - **2a, done (2026-12-05): swapping lists.** "Share" (list editor), "Show my list to them"
     (New game) and "Show my list" (game, Units tab) open a sheet with a QR code of the share
     link, the phone's share menu ("Send…", Web Share API) and Copy link. The other phone's
     camera opens `/lists/import#<code>`, which offers "Use as my opponent's list": in a new game
     (`/play/new#opponent=<code>`) or in a game in progress. New game and the game's "Swap lists"
     box also take a pasted link or list text, or one of your lists. The opponent's list is a
     `ListSnapshot` in `GameSetup.opponentList`, never added to My lists.
   - **2b, done (2026-12-05):** an **Opponent** tab, only when their list is in the game, so the
     rest of the screen is unchanged. Its label carries a small count of their abilities in this
     phase; nothing of theirs is added to Now, Reactions or Passives. Inside: "This phase"
     (their turn: what they can use; your turn: what they can react with; core rules left out),
     "Army rules" (folded) and "Units" (warscroll, enhancements, Mark destroyed, manifestations).
     Score: their battle tactic cards with Completed buttons; the end-of-turn reminder on Now
     shows only the tactics of the player whose turn it is.
3. **More tracking:** wounds per unit/model, ritual points per Priest, manifestations summoned,
   per-ability "show in these phases" override, faction trackers one army at a time.
4. **Battleplans:** current General's Handbook battleplans in our own words (objectives,
   scoring), random pick, deployment overview (drops).
5. **Two phones, one game:** live sync (after Phase 4 accounts, or peer to peer), chess clock,
   game history and stats.

## Open questions for later slices

- Faction trackers: which armies need one, and how much is data versus hand-written per army.
- Abilities whose phase can't be parsed (vague text): a small hand-kept override table, or
  only the per-ability "show in these phases" setting.
- Sync transport: Supabase realtime (Phase 4) or WebRTC with a short pairing code.
