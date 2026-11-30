/**
 * Show what changed in the app data between two upstream commits.
 *
 *   npm run data:diff -- <oldRef> [newRef] [--json] [--out file]
 *
 * newRef defaults to the commit pinned in data-source.json. Each ref is checked out as a git
 * worktree under .data-cache/worktrees/ (kept for reuse; safe to delete).
 * Typical use when bumping the pin: `npm run data:diff -- <currentPin> origin/main`.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Dataset } from '@aos/bsdata';
import { diffData, formatChanges, type DataSnapshot } from './diff.ts';
import { extractAll } from './extract/index.ts';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const source = JSON.parse(readFileSync(join(repoRoot, 'data-source.json'), 'utf8')) as {
  repo: string;
  commit: string;
  dir: string;
};
const dataDir = join(repoRoot, source.dir);

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const option = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const outFile = option('--out');
const refs = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--out');
if (refs.length < 1) {
  console.error('Usage: npm run data:diff -- <oldRef> [newRef] [--json] [--out file]');
  process.exit(1);
}
const [oldRef, newRef = source.commit] = refs as [string, string?];

if (!existsSync(join(dataDir, '.git'))) {
  console.error('No upstream data checkout. Run `npm run data:fetch` first.');
  process.exit(1);
}

const git = (...a: string[]) =>
  execFileSync('git', a, { cwd: dataDir, stdio: ['ignore', 'pipe', 'pipe'] })
    .toString()
    .trim();

function snapshot(ref: string): { commit: string; data: DataSnapshot } {
  const commit = git('rev-parse', '--short', ref);
  const dir = join(repoRoot, '.data-cache', 'worktrees', commit);
  if (!existsSync(dir)) git('worktree', 'add', '--detach', dir, commit);
  const ds = Dataset.fromDirectory(dir);
  const { armies, core } = extractAll(ds, { dataRepo: source.repo, dataCommit: commit });
  return { commit, data: { armies, core } };
}

const a = snapshot(oldRef);
const b = snapshot(newRef);
const changes = diffData(a.data, b.data);
const output = flag('--json')
  ? JSON.stringify({ from: a.commit, to: b.commit, changes }, null, 2)
  : formatChanges(changes, `Data changes ${a.commit} → ${b.commit}`);

if (outFile) {
  writeFileSync(outFile, output);
  console.log(`${changes.length} changes written to ${outFile}`);
} else {
  console.log(output);
}
