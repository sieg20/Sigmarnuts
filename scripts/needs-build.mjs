#!/usr/bin/env node
// Exit code 1 when the production build is missing or older than the code or data it is
// built from (used by "Start Realmforge.bat" to rebuild only when needed); 0 when up to date.
import { existsSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const buildId = join(root, 'apps/web/.next/BUILD_ID');
if (!existsSync(buildId)) process.exit(1);
// A GitHub Pages export (PAGES_BASE_PATH) also builds into .next but can't be served by `npm start`.
if (existsSync(join(root, 'apps/web/.next/export-detail.json'))) process.exit(1);
const built = statSync(buildId).mtimeMs;

function newest(path) {
  if (!existsSync(path)) return 0;
  const s = statSync(path);
  if (!s.isDirectory()) return s.mtimeMs;
  let t = 0;
  for (const name of readdirSync(path)) {
    if (name === 'node_modules' || name === 'generated' || name.startsWith('.')) continue;
    t = Math.max(t, newest(join(path, name)));
  }
  return t;
}

const sources = [
  'apps/web/src',
  'apps/web/public',
  'apps/web/next.config.ts',
  'apps/web/package.json',
  'packages',
  'data-source.json',
  'package-lock.json',
].map((p) => join(root, p));

process.exit(Math.max(...sources.map(newest)) > built ? 1 : 0);
