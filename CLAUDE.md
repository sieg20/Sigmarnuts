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
npm run data:fetch     # clone/update upstream data at the pinned commit (data-source.json)
npm run data:build     # parse it -> packages/aos-data/generated/ (gitignored)
npm run data:diff -- <oldRef> [newRef]   # what changed between two upstream commits
npm test               # vitest (integration tests need the fetched data)
npm run typecheck      # tsc -b
npm run format         # prettier
```

## Layout

```
data-source.json          pinned upstream repo + commit
scripts/fetch-data.mjs    fetches upstream data into .data-cache/ (gitignored)
packages/bsdata/          generic BattleScribe XML parser + id/link resolver (game-agnostic)
packages/aos-data/        AoS extraction: zod schema, extractors, build script -> generated JSON
apps/                     (Phase 1+) the Next.js web app
docs/                     PROGRESS, DECISIONS, DATA
```

## Conventions

- TypeScript strict, ESM, npm workspaces (no pnpm on this machine). Packages export their `src/*.ts`
  directly (no build step); imports use explicit `.ts` extensions.
- `packages/aos-data/src/schema.ts` is the single source of truth for the app data model.
  Types are `z.infer`'d from it.
- Never commit upstream data or generated JSON. Both are rebuilt from the pinned commit.
- No Games Workshop artwork or logos; don't use GW trademarks in the app name/branding.
- Windows dev machine: use `< /dev/null` on long-running npx commands in the Bash tool, or
  they can hang waiting on stdin.
