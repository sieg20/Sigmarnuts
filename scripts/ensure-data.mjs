#!/usr/bin/env node
// Fails fast with instructions when the generated app data is missing.
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const manifest = resolve(root, 'packages/aos-data/generated/manifest.json');
if (!existsSync(manifest)) {
  console.error('\nNo generated game data found. From the repo root run:\n\n  npm run data\n');
  process.exit(1);
}
