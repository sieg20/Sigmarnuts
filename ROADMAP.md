# Roadmap

Each phase ships something usable and depends only on earlier phases. Tick items as they land and
log details in `docs/PROGRESS.md`.

Platform: web app first (installable PWA, offline). App-store builds later via Capacitor.
Everything works on the device without an account until Phase 4.

## Phase 0: Foundation and data pipeline

- [x] Monorepo (npm workspaces), TypeScript strict, Prettier, Vitest, GitHub Actions CI
- [x] Fetch upstream data at a pinned commit (`npm run data:fetch`)
- [x] Generic BattleScribe parser + id/link resolver (`packages/bsdata`)
- [x] AoS data model as zod schema (`packages/aos-data/src/schema.ts`)
- [x] Extract armies: factions + Armies of Renown, units (stats, weapons, abilities, models,
      keywords, points, base sizes), battle traits, formations, enhancements, lores, manifestations
- [x] Tag abilities with phase / player / frequency / reaction (for Battle View)
- [x] Integration tests with spot checks against known warscrolls
- [x] Core rules extraction from the game system file: universal abilities, keyword glossary
      (Ward, Fly...), battle tactic cards
- [x] Regiments of Renown extraction
- [x] Regiment options per hero (for display; full legality is Phase 2)
- [x] Data-update diff script (what changed between two pinned commits)
- [x] Static site on GitHub Pages, deployed on every push to main (`.github/workflows/pages.yml`)

## Phase 1: Rules browser

- [x] Next.js app shell, design system (Tailwind + Radix), light/dark, real desktop layout
- [x] Faction index by Grand Alliance; faction pages (units by role, traits, formations, lores,
      enhancements, Armies of Renown)
- [x] Pre-rendered warscroll pages; keyword hover tooltips linking to core rules
- [x] Ctrl+K search (fuzzy, keyword filters)
- [x] PWA offline caching (pages cached as you visit them)
- [x] Core rules pages: glossary, keyword abilities, battle tactics, universal manifestations,
      Regiments of Renown
- [ ] "Download everything for offline" option (precache all pages)
- [x] Universal core abilities (Rally, All-out Attack...) written in our own words
- **Done when:** every warscroll has its own fast page and search works offline

## Phase 2: List builder

- [x] Legality engine: evaluate BattleScribe constraints/modifiers/conditions generically
      (regiment options, leaders, points cap, unique, enhancement limits, RoR, AoR, Legends),
      with readable error messages (`packages/roster`)
- [x] Engine data for the browser: one self-contained bundle per army (~130 KB gzipped)
- [x] Builder UI: regiments, leader-first unit picker, options/enhancements/loadouts, problems
      panel, warscroll preview, undo/redo (`/lists`)
- [x] Read before you pick: rules text for every battle formation, lore (+ the manifestations'
      warscrolls), enhancement, battle tactic card and Regiment of Renown, with "Compare all"
- [x] Drag-and-drop units between regiments (also a "Move to…" list for touch and keyboard)
- [x] Lists saved on the device (IndexedDB), duplicate/delete
- [ ] Folders and tags for lists
- [x] Import/export: official Warhammer app text format (both ways), PDF/print, server-free
      share links, backups of all lists
- [ ] New Recruit text formats (beyond what name matching already reads)
- **Done when:** a legal 2000-pt list can be built for any faction and the official app's text
  format round-trips

## Phase 3: Damage calculator

- [ ] Exact dice maths with simulation fallback, in a Web Worker
- [ ] Auto-applied abilities: crit variants, Ward, rerolls, ±1 modifiers, Champion, charge bonuses
- [ ] Unit vs unit, list vs list heatmaps, "what does it take to kill X?"
- **Done when:** matches Sigdex on a set of reference matchups

## Phase 4: Accounts and sync

- [ ] Supabase auth, synced lists, version history
- [ ] Share links with preview image cards, list diff
- [ ] Alerts when a data update changes a list's points

## Phase 5: Battle companion

Design and decisions: `docs/PLAY.md`. One phone per player; the opponent's list is optional.

- [x] Slice 1: battle view + game tracker. Abilities of your list by phase and by whose turn,
      round / turn / phase stepper, once-per limits that reset themselves, command points,
      manual VP and battle tactics, destroyed units, undo, saved games, keep-awake, offline
- [x] Fury and rage dice (GHB 2026-27 season rules): rules page, fury/rage tracking, rage costs
      on faction abilities, Activate Place of Power (Ignite Fury)
- [x] Slice 2a: swap lists. Share sheet with a QR code and the phone's share menu; the
      opponent's list kept in the game (from a scanned or pasted link, pasted text or one of your
      lists), at New game or mid-game
- [x] Slice 2b: opponent's list in play (an Opponent tab with their warscrolls and army rules,
      their reactions in your turn, their abilities in theirs), score both sides
- [ ] Slice 3: wound tracking, ritual points, manifestations, per-ability phase override,
      faction trackers
- [ ] Slice 4: battleplans written in our own words (objectives, scoring), deployment overview
- [ ] Slice 5: live games synced between two phones, chess clock, game history and stats

## Phase 6: Collection and hobby

- [ ] Model inventory, painting status, "what can I build from what I own", wishlist cost

## Phase 7: Campaigns and community

- [ ] Path to Glory manager (rosters, glory points, injuries, territory map)
- [ ] Clubs/leagues, meta stats

## Phase 8: AI assistant and app stores

- [ ] Rules assistant citing the rule used; list from screenshot
- [ ] Capacitor store builds, translations
