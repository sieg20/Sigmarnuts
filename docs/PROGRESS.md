# Progress

The live handoff document. **Update it at the end of every session.**

## Current status (2026-11-30)

**Phase 0 (foundation and data pipeline) is complete.** Phase 1 (rules browser) is next and
has not started. Check with the user before starting it.

Working:

- `npm run data:fetch && npm run data:build` builds **101 armies** (27 factions + 74 Armies of
  Renown), **3,061 unit entries** and `core.json`, with 0 warnings, in about 2 s.
- Output in `packages/aos-data/generated/` (shape: `packages/aos-data/src/schema.ts`):
  - `manifest.json`: army list, data commit, warnings
  - `armies/<slug>.json`: units (warscrolls + regiment options), battle traits, formations,
    enhancements, spell/prayer/manifestation lores
  - `core.json`: 7 battle packs, keyword abilities (Ward/Fly/Guarded Hero...), weapon-ability
    and terrain glossary, 12 battle tactic cards (by battle pack), 6 universal manifestation
    lores + 18 manifestations, 81 Regiments of Renown (points, abilities, units) and 14 RoR-only
    warscrolls
- `npm run data:diff -- <oldRef> [newRef]` prints what changed between upstream commits
  (e.g. `68fadd5 c093c13` shows Gotrek's RoR going from 220 to 270 pts).
- 36 tests pass, typecheck is clean, Prettier is clean.
- Spot-checked against sigdex.io: Gardus Steel Soul (stats, weapon, abilities, base size,
  points, regiment options) and the Stormcast roster, enhancements, lores and manifestations.

Not done yet:

- No GitHub remote, so CI (`.github/workflows/ci.yml`) has never run.

## Next steps: Phase 1 (rules browser)

1. Scaffold `apps/web`: Next.js (App Router, static export-friendly), Tailwind, Radix
   primitives, `transpilePackages: ['@aos/aos-data', '@aos/bsdata']`. Add it to the root
   `tsconfig.json` references and the CI workflow.
2. Data access layer in the app: read `generated/*.json` at build time; `generateStaticParams`
   for `/army/[slug]` and `/army/[slug]/unit/[unit]`.
3. Pages: home (factions grouped by Grand Alliance, Armies of Renown under their parent),
   faction page (units by role, battle traits, formations, enhancements, lores, AoRs),
   warscroll page (stats, weapons table, ability cards coloured by `color`, keywords,
   regiment options, models/base sizes), core rules page (glossary, battle tactics, RoR).
4. Rich-text renderer using `parseRichText`; keyword hover tooltips from
   `core.keywordAbilities` + `core.rules` (weapon abilities like "Crit (Mortal)").
5. Ctrl+K search (e.g. a prebuilt MiniSearch/FlexSearch index over units, abilities, rules).
6. PWA: manifest + service worker caching for offline use.
7. Write the universal core abilities (Rally, All-out Attack...) as our own paraphrased data
   (see DECISIONS.md), since the upstream data doesn't have them.

## Open questions / known issues

- Points are the **base** points from the faction's entry link. Battle-pack-specific points
  modifiers aren't applied (seasonal variants are separate units flagged `conditional`).
- `conditional: true` means "hidden by default upstream"; it doesn't say _when_ it's shown.
  The Phase 2 engine will evaluate that.
- Which factions may take each Regiment of Renown isn't extracted yet (see DATA.md). Phase 2.
- 18 faction heroes have no regiment options extracted (Anvil of Apotheosis custom heroes,
  some Legends, Gotrek/Shadow Queen/Lorai). Their options are in hidden rule text (`notes`).
- Unit `notes` contain hidden upstream rules other than base size (e.g. Cities of Sigmar
  "Freeguild Officer" options). Review how to display them in Phase 1.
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
