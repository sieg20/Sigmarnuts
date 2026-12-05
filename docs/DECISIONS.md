# Decisions

Short records of non-obvious choices. Newest last. Change a decision by adding a new entry that
supersedes the old one.

## 2026-11-30: Web app first, works without an account

Installable PWA (Next.js) first; wrap with Capacitor for app stores later. All features work
on the device without an account until Phase 4 (Supabase), so we don't build sync before
there's anything to sync.

## 2026-11-30: Free hobby project, built so paid features could be added later

No Games Workshop artwork/logos, no GW trademarks in branding. The upstream data repo has no
licence file. Ask its maintainers before any commercial use.

## 2026-11-30: npm workspaces instead of pnpm + Turborepo

pnpm isn't installed on the dev machine and corepack may need admin rights on Windows. npm
workspaces are enough at this size. Revisit if build orchestration gets slow.

## 2026-11-30: Packages export TypeScript source directly

`@aos/bsdata` and `@aos/aos-data` point `main`/`exports` at `src/*.ts` with explicit `.ts`
import extensions (`allowImportingTsExtensions`). No per-package build step; scripts run via
`tsx`, tests via Vitest, and Next.js will use `transpilePackages`.

## 2026-11-30: Data source is opengameproject/aos-data (BattleScribe XML), pinned by commit

This is what Sigdex uses. Pinned in `data-source.json` so builds are reproducible. Bump the pin
deliberately (`npm run data:fetch -- --latest`, then update the commit and re-run the tests).

## 2026-11-30: Two data layers: generic BattleScribe engine + AoS display model

Army legality (regiment options, Armies of Renown restrictions, enhancement limits) is encoded
in BattleScribe's generic constraint/modifier/condition language, not as plain lists. So:

- `packages/bsdata` parses the XML with full fidelity (every constraint/modifier kept) and
  resolves links. Phase 2's legality engine will evaluate that model generically, like
  BattleScribe/New Recruit do, instead of hand-coding per-faction rules.
- `packages/aos-data` derives a clean, validated display model (warscrolls, abilities, lores...)
  for the UI. It does not evaluate conditions; things hidden by default are flagged
  `conditional: true`.

## 2026-11-30: Generated JSON is not committed

`packages/aos-data/generated/` (~7 MB raw) is rebuilt from the pinned commit in ~2 s. CI builds
it before typecheck/tests.

## 2026-11-30: Rich text keeps upstream markup

Effects keep `**bold**` and `^^keyword^^` markup; the UI tokenises with `parseRichText` so
keywords can become tooltips/links. Rend is stored as printed upstream ("1" means -1).

## 2026-11-30: Regiment options extracted for display now, legality later

Leaders' regiment options ("0-1 Gryph-hounds, Any WARRIOR CHAMBER") are derived from the
`Regimental Option` / `Regimental Hero` category modifiers (see DATA.md). It's good enough for
warscroll pages and matches Sigdex, but it isn't a legality check. The Phase 2 engine stays the
authority for what a list may contain.

## 2026-11-30: Write the universal core abilities ourselves

Rally, All-out Attack, Redeploy and the other core abilities aren't in the upstream data. Battle
View needs them, so we write short paraphrased versions (not copied rules text) in
`packages/aos-data`.

Done 2026-12-01 in `src/core-abilities.ts`: hand-written TypeScript (not JSON) so the shape is
type-checked against the `Ability` schema and the existing ability cards render them. They
follow the current rules only (2026-27 Commands/Magic), with the source named in the data and on
the page; keeping per-battle-pack versions isn't worth it until Battle View needs older packs.
Keywords use the upstream markup (`**^^Wizard^^**`) so tooltips work the same way.

## 2026-11-30: Data diffs use git worktrees of the upstream checkout

`npm run data:diff -- <old> [new]` checks out each ref as a worktree under
`.data-cache/worktrees/` and runs the same extractor on both. The comparison
(`src/diff.ts`) is a pure function so the app can reuse it for "points changed" alerts.

## 2026-11-30: Web app: Next.js 16 with static generation, no static export

Every army, warscroll and rules page is pre-rendered at build time (~3,200 pages, ~15 s) from the
generated JSON via `generateStaticParams`. We deliberately don't use `output: 'export'`, to keep
server features available for Phase 4 (accounts/sync). Tailwind 4 (CSS-first tokens in
`globals.css`), Radix for tooltip/dialog, system fonts (no build-time font downloads).

## 2026-11-30: Search is a static JSON index + MiniSearch in the browser

`/search-index.json` is a statically generated route (units, abilities by name, keywords,
enhancements, lores, rules, battle tactics, RoR). The Ctrl+K dialog downloads it on first open
and indexes it with MiniSearch (prefix + fuzzy). No server needed, works offline once cached.

## 2026-11-30: Offline via a hand-written service worker

`public/sw.js`: pages network-first (fresh data when online, cached copy offline), hashed
`/_next/static` assets cache-first, everything else stale-while-revalidate. Registered in
production builds only. Pages are cached as you visit them; a "download all" option is a
later addition.

## 2026-11-30: Tooltips open on tap as well as hover

Keyword and weapon-ability tooltips (Radix Tooltip) are controlled so a tap/click opens them;
hover-only tooltips don't work on phones, which is where the app gets used at the table.

## 2026-11-30: The list builder evaluates the BattleScribe data generically

`packages/roster` implements BattleScribe's constraint/modifier/condition semantics instead of
hand-coding AoS rules, so regiment options, Armies of Renown, Regiments of Renown, seasonal
battle packs and new releases work from the data alone. Where the semantics aren't documented
we chose (and tested against known-legal lists):

- **Passes until stable.** Modifiers can depend on categories other modifiers add (a hero becomes
  Regimental Leader, which adds Regimental Option to units in its force). Each node is
  recomputed from its definition every pass; its own conditions see its in-progress state and
  other nodes' latest states. This makes "the first hero in a regiment is its leader" stable.
- **Modifiers from other selections apply first** (`affects=self.entries...`), then the
  entry's own, so "hidden unless Regimental Option" sees the leader's option.
- **Group conditions are evaluated from the selection that owns the group** (so
  "parent instanceOf <battle pack>" on a group under a root entry works).
- **Roster scope counts every force**, child forces included, whatever
  `includeChildForces` says (otherwise "1 artefact per army" wouldn't span regiments).
- **Units bought in multiples** (`number`): parent-scoped limits are per instance (5 weapons
  for 5 models).
- **Starting loadouts**: a required pick-one group with no default gets its first option, so a
  new unit is legal and the user can swap; bigger picks (2 battle tactic cards) are left to the
  user.

## 2026-11-30: One self-contained engine bundle per army

Catalogues link to libraries that link to more (Lores and Path to Glory link to every faction),
so an army's link closure was ~8 MB / 750 KB gzipped. `bundleCatalogue` follows only the entry
links reachable from the army's root entries, resolved from the army's scope, into one file with
the army's id: ~1.3 MB / ~130 KB gzipped, plus the game system (62 KB gzipped). A test checks
that bundles and the full data give identical results. Path to Glory catalogues are left out
until Phase 7.

## 2026-11-30: `next-env.d.ts` is not committed

Next 16 writes it with imports of generated route types under `.next/`. The web typecheck
script runs `next typegen` first, so a fresh checkout typechecks without a build.

## 2026-11-30: Lists live in IndexedDB; one static editor page

Saved lists are plain `Roster` JSON in IndexedDB (`realmforge` / `lists`) with a small
summary (army, battle pack, points, error count) so "My lists" doesn't load any engine data.
Nothing derived is stored; the editor recomputes everything, so lists survive data updates.
The editor is one static page, `/lists/edit?id=...`, not `/lists/[id]`: the app is
statically generated and list ids only exist on the device, and the service worker can serve
the one cached page for every id offline. Sync (Phase 4) will move the same records to a server.

## 2026-11-30: The builder shows the data, minus another app's UI

The builder shows what the data offers, with three filters, all data-driven where possible:
upstream `Reference` entries and display-only `Configuration` toggles (`/^Hide /`) aren't
offered; `add error` texts written for New Recruit's screens are dropped (they repeat a rule
the engine reports in its own words); a group limited to 1 (per slot or per army) behaves like
radio buttons, so picking another option swaps in one undo step (`swapSelection`) instead of
making the user remove the first. Counters appear only where the data allows several of an
entry in a slot.

## 2026-11-30: Data URLs carry the data version

The engine combines several files (game system + army + Regiments of Renown). The service
worker serves them stale-while-revalidate, which after a data update could mix an old army file
with a new game system for one load. Engine URLs therefore end in `?v=<generatedAt>`, so a
rebuild means new cache keys. (The warscroll preview's display data isn't versioned; a stale
preview is harmless.)

## 2026-12-01: Hosting on GitHub Pages as a static export

Everything is already pre-rendered at build time and the builder runs in the browser, so the
whole app works as static files; GitHub Pages is free and the user had it set up. The same code
builds both ways: with `PAGES_BASE_PATH` set (only in `pages.yml`) it's a static export under
`/<repo>/` with trailing slashes (a static host can't tell `rules.html` from a `rules/` folder);
without it, the normal server build for `npm start` and the start script, unchanged. Next 16
still writes its working files to `.next` during an export, so `needs-build.mjs` treats an
export build (`.next/export-detail.json`) as stale rather than giving exports their own folder.
Any URL not made by `next/link` or the router must use `withBase` (`src/lib/base-path.ts`).

## 2026-12-02: Option details come from the display data, matched by entry id

The builder explains options (formations, lores, enhancements, tactic cards, Regiments of
Renown) with the same extracted data the rules pages use, not by parsing the engine bundles'
profiles again: one rendering (ability cards, tactic tiers, warscrolls) and no second parser.
The extracted option ids are the selection entry ids the engine offers, so the lookup is exact;
tactic cards (merged by name across battle packs) record theirs in `entryIds`. Upstream rules
text is shown as the rules pages already show it; only text we write ourselves must be in our
own words. Options are explained in a side sheet with Choose buttons, rather than inline text,
so the options panel stays compact and a whole group can be compared in one place. The army and
core files are now fetched with `?v=` like the engine files, since a stale copy could miss
fields the builder relies on.

## 2026-12-02: Import/export: the official app's text layout, names matched through the engine

The list text we write and read is the layout the official app exports, because that's what
players paste into chats and send to tournaments, and other tools already read it. We write our
own footer ("Created with Realmforge"), never the official app's. Import doesn't trust the
text: every line is placed by name through `choices()` (so the engine decides what's allowed),
points come from the data (a difference is reported), and lines that match nothing are listed
for the user instead of guessed. The army is found from the header when it's named, otherwise
the user picks it. Share links carry the whole list in the URL fragment (deflate + base64url,
entry ids and counts only), so they work on GitHub Pages with no server and the list never
reaches one; a version prefix (`1.`) leaves room to change the packing. Backups are one JSON
file of every saved list; restoring never overwrites a list edited on this device since.

## 2026-12-04: A selection's category modifiers are applied before its other modifiers

BattleScribe doesn't define the order of a selection's own modifiers. We used to apply plain
modifiers before modifier groups, which broke units whose "hidden unless Regimental Option"
(or an error modifier) depends on a category one of their own groups adds: the picker didn't
offer a Murknob with Belcha-banna under a Killaboss on Vulcha, and a Big Waaagh! list with equal
Ironjawz and Kruleboyz regiments still errored. Now each pass applies external modifiers, then
the selection's own `category` modifiers (plain and grouped), re-runs once more if that added a
category something else waits on, then the rest. Across every army this only _added_ picker
choices (119, all consistent with the warscrolls' regiment options); no list became illegal.

## 2026-12-04: The picker blocks what the checker would flag at once

`choices()` now also marks as blocked: a unit when its force is full (force-level max on
selections, e.g. a Regiment's "leader + 3", shown as "Regiment is full (4 units)"), and a unit
holding a category whose limit is reached in that force ("Not allowed with this leader" when
the limit is 0). Offering them and then showing an error was confusing. The importer doesn't
skip such lines: it falls back to adding the entry anyway when the parent is a force, so an
imported list that breaks a rule shows the error instead of silently losing a unit.

## 2026-12-04: Which battle packs an army can use is computed at build time

The New list screen only offers the battle packs whose Regiment force the army can add
(`battlePacksByArmy` in `index.json`, computed by `data:build` with the roster engine), and
says so when an army is in none. Computing it in the browser would need the army's bundle
before the user picks; reading the whitelist conditions directly would duplicate engine logic.
`@aos/aos-data` now depends on `@aos/roster` for this (build script only).

## 2026-12-04: A pick the data no longer allows stays visible, in red, so it can be removed

An option already picked can become hidden later (a General once a WARMASTER joins the army).
Hidden entries aren't choices, so its button used to vanish while "General can't be taken here"
stayed. The options panel now lists such picks as red "Can't be taken here · click to remove"
buttons. It's the same set the checker reports, so legal lists never show one.

## 2026-12-04: Data fetches retry server errors

`fetchJson` retries a 5xx twice (300 ms, 600 ms). Only `npm run dev` produces them (the first
request to a `/data/*` route while it compiles), but a list failing to open until a reload
looked like a real bug. 4xx and network errors still fail at once.

## 2026-12-05: Moving units between regiments: pointer events, engine-checked targets

Units are dragged by a grip with pointer events (pointer capture, `elementFromPoint` to find
the card under the finger), not the HTML5 drag-and-drop API, which doesn't fire for touch in
mobile browsers. The same grip opens a "Move to…" list on click, tap or Enter, so moving works
from the keyboard too. No drag library: the drop targets are whole force cards, there is no
reordering within a force (the first hero in a regiment is its leader, so order matters and a
drag could quietly change the leader).

Where a unit may go comes from `moveTargets` in `@aos/roster`: the forces whose `choices()`
offer the same entry, judged on a copy of the roster without the unit, so its own count
doesn't block it (a unique hero, a "1 per army" unit, the General). Forces that don't offer
the entry at all are shown as not allowed, with a reason worked out in the UI (no leader yet,
or this leader can't take it). Moving a leader out of its regiment is allowed; the problems it
leaves behind show as usual and Undo puts it back.

## 2026-12-05: Play mode: one phone per player, a game is an event log

Planned with the user (details in `docs/PLAY.md`). Each player runs their own army on their own
device; the opponent's list is optional. The first slice is a battle view plus a real game
tracker (round, turn, phase, CP, VP, once-per limits), not a phase filter like sigdex's.
Scoring starts as manual VP because the upstream data has no battleplans.

A game is its setup plus an append-only list of events, and the state is a pure fold over them.
That gives undo, a history to show after the game, and the unit two phones would exchange when
sync arrives. The list is copied into the game so editing it later doesn't change a game.

## 2026-12-05: Play mode slice 1: no paid features, limits derived, reactions by keyword

- Nothing in play mode is behind a paywall (the user's instruction). Features sigdex charges
  for (game tracking, limits) are free here.
- Uses are stored as events with where they happened (round, turn, phase); "used" is derived
  per limit (once per phase / turn / battle round / battle), so limits reset with no reset code
  and undo can't leave them wrong. Commands are once per phase per army with their CP cost;
  spells and prayers once per turn per army unless Unlimited (the 4th edition core rules).
- CP: 4 a round, +1 for the underdog, +1 when the opponent has more auxiliary units; unused CP
  are lost at the next round. The underdog is suggested from the score, but the player picks.
- Reactions have no phase in the data; we guess it from the abilities their trigger names
  (Fight -> combat, Charge -> charge, Shoot -> shooting, spell/prayer -> hero, move/run/retreat
  -> movement) and whose turn from "opponent" / enemy-turn commands. Anything unmatched shows in
  "Reactions & any time", so nothing is lost.
- One IndexedDB database for the app (`lib/idb.ts`), version bumped to 2 to add `games`, so
  lists and games share one opener and upgrades don't race.
- The Factions nav link is hidden on phones: the logo already links home, and the header needs
  the room for Play.

## 2026-12-05: The opponent's army lives on its own tab (no clutter on Now)

The user asked that the opponent's abilities not clutter the play screen. So nothing of theirs is
mixed into Now, Reactions or Passives: they get one tab, shown only when their list is in the
game, whose label carries a small count of their abilities in the current phase (the cue to
look). Inside, three small views (This phase, Army rules folded, Units). Core and season rules
are left out of their index (the same for both armies; you already see them on your side).
Their abilities are read-only: no Use buttons, no once-per tracking. Their unit ids are prefixed
`opp:` so a destroyed or summoned unit of theirs never touches yours (both lists can share a
manifestation or be the same saved list). Tactic events got an optional `side` (absent = you,
so older games replay unchanged). The end-of-turn score reminder shows only the active player's
tactics, so it doesn't grow either.

## 2026-12-05: Swapping lists at the table: QR code of the share link, no server

To get the opponent's list onto your phone, one player shows a QR code of the existing share
link and the other scans it with the phone's own camera app. No in-app scanner: the
BarcodeDetector API isn't in iOS Safari or desktop Chrome on Windows, and every phone camera
already opens links. The QR is drawn by `uqr` (small, no dependencies) as an SVG path, black on
white, error correction L to keep it small: the longest share links (~1,000 characters) are
version 22 (109×109), checked to decode with jsQR. "Send…" (Web Share API) is shown where the
browser has it, for sharing over a chat app instead.

The opponent's list is kept in the game (`GameSetup.opponentList`, a snapshot like your own
list), not saved to My lists: other people's armies would clutter it. A game also keeps its own
list's share code (`ListSnapshot.shareCode`), so "Show my list" works mid-game even if the list
was edited or deleted since. The opponent's list can be added, changed or removed mid-game
(the setup was fixed before). A pasted list where no unit matches the army is refused
rather than kept empty.

## 2026-12-05: Fury and rage dice: hand-written season rules, tracked in play mode

The 2026-27 handbook's fury level / rage dice rules aren't in the upstream data, so they join the
hand-written core abilities as group `season`, tied to the GHB 2026-27 battle pack id (other
battle packs don't show them in play mode). Source: Wahapedia's handbook page, which the user
confirmed matches the printed book; wording is ours.

Play mode tracks your fury level, your rage dice and the opponent's fury level (not the
opponent's rage dice: their resource, and they rarely matter to you). Raising the Heat asks
"attacker or defender" and sets both levels; Simmering Rage is applied by the round start event
(rage dice = fury level, the old ones are lost); Fight Through the Pain lowers your fury per die.
Faction abilities get "Use with N rage" buttons from their effect text (`rageUseOf`), and the
"opponent's fury level is lower than yours" bump is applied by the use event. Anything else
(6s on Eruption of Fury, abilities that give rage dice or fury) is a manual −/+ in the status
bar. Each change is one event, so undo works the same as for command points.

Bold glossary terms in rules text now get tooltips too (`**rage dice**`, `**fury level**`), not
only `^^keywords^^`: a bold phrase is only a tooltip when the glossary has that exact name.

## 2026-12-05: Play mode hides abilities no unit can use, from the Declare's keywords

The user wants the phases as clean as possible. An ability is hidden when the first
"friendly <keywords>" in its Declare (or Used By) names keywords that no unit still on the
battlefield has: Unbind without a Wizard, Sacred Rites without a Priest, a Lethis prayer
without a Lethis Priest. It errs on showing: "non-" keywords are ignored, a phrase made of a
keyword we've never seen doesn't hide anything, keywords any ability in the army can give
("has the **^^Pledged to Khorne^^** keyword") count for every unit, the army's own name counts
as a keyword (Army of Renown warscrolls don't carry it), and Anvil of Apotheosis heroes and
units with no warscroll count as having every keyword. An all-army test checks that, with every
unit of an army in the list, fewer than 8 non-core abilities are still hidden.
