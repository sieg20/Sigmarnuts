# CLAUDE.md: start here

An Age of Sigmar (4th edition) companion app inspired by sigdex.io, with many improvements.
List builder, warscrolls/rules browser, battle companion, damage calculator, score tracker.

## Before doing anything in a new session

1. Read `docs/PROGRESS.md`. It has the **current status, the next task, and open issues**.
2. Skim `ROADMAP.md` for the phase you are in.
3. `docs/DECISIONS.md` explains choices already made. Don't re-litigate them without a reason.
4. `docs/DATA.md` explains the upstream BattleScribe data. Read it before touching parsing.

## Keep the handoff docs current (required)

At the end of every working session (or when stopping mid-task):

- Update `docs/PROGRESS.md`: status, what was done (dated session log entry), exact next steps,
  and any half-finished work.
- Tick items in `ROADMAP.md`.
- Add to `docs/DECISIONS.md` when you make a non-obvious choice.
- Add to `docs/DATA.md` when you learn something about the upstream data.

## Commands

```bash
npm install            # once
npm run dev            # web app dev server on http://localhost:3000 (needs generated data)
npm run build          # data:build + production build of the web app (~3,200 static pages)
npm start              # serve the production build on http://localhost:3000
"Start Realmforge.bat"  # Windows double-click: install/data/build if needed, start, open browser
npm run data:fetch     # clone/update upstream data at the pinned commit (data-source.json)
npm run data:build     # parse it -> packages/aos-data/generated/ (gitignored)
npm run data:diff -- <oldRef> [newRef]   # what changed between two upstream commits
# GitHub Pages (https://sieg20.github.io/Sigmarnuts/): .github/workflows/pages.yml deploys on
# push to main. PAGES_BASE_PATH=/Sigmarnuts switches the web build to a static export in
# apps/web/out; fetch()/plain URLs must use withBase() from apps/web/src/lib/base-path.ts.
npm test               # vitest (integration tests need the fetched data)
npm run typecheck      # tsc -b + web app (next typegen && tsc)
npm run format         # prettier
```

## Layout

```
data-source.json          pinned upstream repo + commit
scripts/fetch-data.mjs    fetches upstream data into .data-cache/ (gitignored)
packages/bsdata/          generic BattleScribe XML parser + id/link resolver (game-agnostic)
packages/aos-data/        AoS extraction: zod schema, extractors, build script -> generated JSON
packages/roster/          list builder engine: roster model, BattleScribe constraint/modifier
                          evaluation, readable errors, "what can I add", edits (game-agnostic)
apps/web/                 Next.js 16 app (App Router, Tailwind 4, Radix). Pages are statically
                          generated from packages/aos-data/generated at build time; the list
                          builder (/lists, src/lib/builder) runs the roster engine in the browser
docs/                     PROGRESS, DECISIONS, DATA
```

## Conventions

- TypeScript strict, ESM, npm workspaces (no pnpm on this machine). Packages export their `src/*.ts`
  directly (no build step); imports use explicit `.ts` extensions.
- `packages/aos-data/src/schema.ts` is the single source of truth for the app data model.
  Types are `z.infer`'d from it.
- Never commit upstream data or generated JSON. Both are rebuilt from the pinned commit.
- Web app: server components read data via `apps/web/src/lib/data.ts` (fs, build time only).
  Client components must not import it; pass data as props or use `@aos/aos-data/text`.
- The app name "Realmforge" is a placeholder; it lives in `layout.tsx`, `manifest.ts`, `sw.js`.
- No Games Workshop artwork or logos; don't use GW trademarks in the app name/branding.
- Windows dev machine: use `< /dev/null` on long-running npx commands in the Bash tool, or
  they can hang waiting on stdin.
