# Progress

The live handoff document. **Update it at the end of every session.**

## Current status (2026-11-30)

**Phase 0 is complete. Phase 1 (rules browser) is usable: the core is done, 2 smaller items are
left.** Phase 2 (list builder) has not started. Check with the user before starting it.

### Try it

```bash
npm install
npm run data      # fetch + build the game data (first time / after a data bump)
npm run build     # production build of the web app (~3,200 static pages)
npm start         # http://localhost:3000
```

(`npm run dev` for a dev server with hot reload; the service worker only runs in `npm start`.)

### What works

- **Data** (`packages/aos-data/generated/`): 101 armies (27 factions + 74 Armies of Renown),
  3,061 unit entries, `core.json` (battle packs, keyword abilities, glossary, 12 battle tactic
  cards, universal manifestations, 81 Regiments of Renown). 0 warnings. `npm run data:diff`
  reports changes between upstream commits.
- **Web app** (`apps/web`, Next.js 16):
  - Home: factions by Grand Alliance with unit/AoR counts.
  - Faction page: Armies of Renown links, warscrolls grouped by role, battle traits,
    formations, enhancements (seasonal tables flagged), lores; sticky section nav.
  - Warscroll page: stats (incl. ward), ranged/melee weapon tables (rend shown as -1),
    ability cards coloured by type, regiment options, keywords, models/base sizes, "Also in"
    links to other armies with the same warscroll.
  - Rules: glossary, keyword abilities, battle tactics by battle pack, universal manifestation
    lores (+ warscrolls at `/rules/unit/<slug>`), Regiments of Renown page.
  - Tooltips for keywords (Ward, Fly) and weapon abilities (Crit, Anti-X, Charge...), on hover,
    focus and tap.
  - Ctrl+K (or `/`) search over units, ability names, keywords, enhancements, lores, rules.
  - Light/dark theme (system default + toggle), responsive down to 375px wide.
  - PWA: manifest + service worker (`public/sw.js`); visited pages work offline.
- 47 tests pass, typecheck is clean (packages + web), Prettier is clean, production build passes.
- Checked in the browser pane: home, Stormcast faction page, Gardus and Vanguard-Raptors
  warscrolls, tooltips (hover + tap), search, light theme at phone width, rules, RoR, manifestation.

### Not done / not verified

- Offline mode wasn't tested by actually going offline (service worker registers and activates).
- No GitHub remote, so CI (`.github/workflows/ci.yml`) has never run.

## Next steps

1. Rest of Phase 1:
   - "Download everything for offline" button: precache all pages (or the army JSON + a
     client-rendered fallback) for use at events with no signal.
   - Universal core abilities (Rally, All-out Attack/Defence, Redeploy, Counter-charge, Covering
     Fire, At the Double, Power Through...) as our own paraphrased data in `packages/aos-data`
     (see DECISIONS.md); show them on the rules page. Needed for Phase 5 Battle View too.
2. **Phase 2: list builder** (ask the user first). Start with the legality engine in a new
   package (e.g. `packages/rules-engine`): evaluate BattleScribe constraints, modifiers and
   conditions over a roster model, built on `@aos/bsdata`. See DATA.md "Regiment options" and
   "Legality" for the encoding.

## Open questions / known issues

- Points are the **base** points from the faction's entry link. Battle-pack-specific points
  modifiers aren't applied (seasonal variants are separate units flagged `conditional`).
- `conditional: true` means "hidden by default upstream"; it doesn't say _when_ it's shown.
  The Phase 2 engine will evaluate that.
- Which factions may take each Regiment of Renown isn't extracted yet (see DATA.md). Phase 2.
- 18 faction heroes have no regiment options extracted (Anvil of Apotheosis custom heroes,
  some Legends, Gotrek/Shadow Queen/Lorai). Their options are in hidden rule text (`notes`).
- Unit `notes` (hidden upstream rules, e.g. Anvil of Apotheosis options) are shown under "Notes"
  on the warscroll as-is.
- 83 upstream texts have unbalanced `**`/`^^` markup; the parser drops the stray markers, so a
  few keywords in those texts render as plain text.
- `core.keywordAbilities` has two "Activate Place of Power" variants with the same name.
- The upstream repo has no licence file. Ask the maintainers before any commercial use.
- The test list "Decisive Lord-Veritant" was created on sigdex.io in the in-app browser
  during research (stored only in that browser's local storage). Harmless; delete it if you like.

## Session log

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
