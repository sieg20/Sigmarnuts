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
