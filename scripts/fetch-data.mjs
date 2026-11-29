#!/usr/bin/env node
// Fetches the upstream BattleScribe data (opengameproject/aos-data) at the
// commit pinned in data-source.json. Re-run after bumping the pinned commit.
//
//   npm run data:fetch            -> checkout pinned commit
//   npm run data:fetch -- --latest -> checkout origin/main and print its hash
//                                    (then update data-source.json yourself)
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = JSON.parse(readFileSync(resolve(root, 'data-source.json'), 'utf8'));
const dir = resolve(root, source.dir);
const latest = process.argv.includes('--latest');

const git = (...args) =>
  execFileSync('git', args, { cwd: dir, stdio: ['ignore', 'pipe', 'inherit'] })
    .toString()
    .trim();

if (!existsSync(resolve(dir, '.git'))) {
  console.log(`Cloning ${source.repo} -> ${source.dir}`);
  execFileSync('git', ['clone', '--quiet', source.repo, dir], { stdio: 'inherit' });
} else {
  console.log('Fetching updates...');
  git('fetch', '--quiet', 'origin');
}

const target = latest ? 'origin/main' : source.commit;
git('checkout', '--quiet', '--detach', target);
const head = git('rev-parse', '--short', 'HEAD');
console.log(
  `aos-data is at ${head}${latest ? ' (latest; update data-source.json to pin it)' : ''}`,
);
