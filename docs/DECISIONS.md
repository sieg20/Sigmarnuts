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
View needs them, so we'll write short paraphrased versions (not copied rules text) in
`packages/aos-data` when Phase 1/5 needs them.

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

## 2026-11-30: `next-env.d.ts` is not committed

Next 16 writes it with imports of generated route types under `.next/`. The web typecheck
script runs `next typegen` first, so a fresh checkout typechecks without a build.
