# Progress

The live handoff document. **Update it at the end of every session.**

## Current status (2026-11-30)

**Phase 0 (foundation and data pipeline): core done, 4 smaller items left.**

Working:

- `npm run data:fetch && npm run data:build` builds **101 armies** (27 factions + 74 Armies of
  Renown), **3,061 unit entries**, with 0 warnings, in about 2 s.
- 28 tests pass (`npm test`), typecheck is clean (`npm run typecheck`), Prettier is clean.
- Output: `packages/aos-data/generated/manifest.json` + `generated/armies/<slug>.json`
  (shape: `packages/aos-data/src/schema.ts`).
- Spot-checked against sigdex.io: Gardus Steel Soul (stats, weapon, abilities, base size, points)
  and the Stormcast roster, enhancements, lores and manifestations.

Not done yet:

- Nothing is committed (the git repo was initialised on `main` with no commits).
- No GitHub remote, so CI (`.github/workflows/ci.yml`) has never run.

## Next steps (in order)

1. **Core rules extraction** (`packages/aos-data/src/extract/core.ts` → `generated/core.json`):
   - Keyword glossary: `categoryEntries` in the `.gst` with `infoLinks` to profiles (e.g.
     `WARD (5+)` → "Ward Save", `FLY` → "Fly", `HERO` → "Guarded Hero"). Phase 1 tooltips need it.
   - Universal/core abilities: `.gst` `sharedProfiles`, `sharedRules`, root `rules`.
   - Battle tactic cards: profiles with `typeName="Battle Tactic Card"` (12 of them;
     characteristics Card/Affray/Strike/Domination).
   - Universal manifestation lores (in `Lores.cat`).
2. **Regiments of Renown**: `Regiments of Renown.cat` + one `forceEntry` per RoR in the `.gst`.
   Output: name, points, units (with links to the army files), abilities, which factions may take it.
3. **Regiment options for display** ("0-1 Stormcast Exemplar, Any Warrior Chamber"): decide
   whether to derive them from the `Regiment` force entry constraints (see DATA.md "Legality")
   or wait for the Phase 2 engine. A quick look at how the constraints map is the first step.
4. **Data diff script**: `npm run data:diff -- <oldCommit> <newCommit>` printing points and
   warscroll changes per army. Feeds the "what changed" feature and points-change alerts.
5. Then **Phase 1**: scaffold `apps/web` (Next.js App Router, Tailwind, Radix,
   `transpilePackages: ['@aos/aos-data', '@aos/bsdata']`). Pre-render faction and warscroll pages
   from the generated JSON.

## Open questions / known issues

- Points are the **base** points from the faction's entry link. Battle-pack-specific points
  modifiers aren't applied (seasonal variants are separate units flagged `conditional`).
- `conditional: true` means "hidden by default upstream"; it doesn't say _when_ it's shown.
  The Phase 2 engine will evaluate that.
- Unit `notes` contain hidden upstream rules other than base size (e.g. Cities of Sigmar
  "Freeguild Officer" options). Review how to display them in Phase 1.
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
