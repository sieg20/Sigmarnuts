/**
 * Build the app data from the fetched BattleScribe files.
 *
 *   npm run data:build
 *
 * Reads  .data-cache/aos-data (see data-source.json; fetch with `npm run data:fetch`)
 * Writes packages/aos-data/generated/
 *          manifest.json          list of armies + data version + warnings
 *          armies/<slug>.json     one file per faction / Army of Renown
 *          core.json              battle packs, keyword abilities, glossary, battle tactics,
 *                                 universal manifestations, Regiments of Renown
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Dataset } from '@aos/bsdata';
import { extractAll } from './extract/index.ts';
import { Army, Core, Manifest } from './schema.ts';

const pkgRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = resolve(pkgRoot, '../..');
const source = JSON.parse(readFileSync(join(repoRoot, 'data-source.json'), 'utf8')) as {
  repo: string;
  commit: string;
  dir: string;
};
const dataDir = join(repoRoot, source.dir);
const outDir = join(pkgRoot, 'generated');

if (!existsSync(dataDir)) {
  console.error(`No data at ${dataDir}. Run \`npm run data:fetch\` first.`);
  process.exit(1);
}

const head = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: dataDir })
  .toString()
  .trim();
if (!source.commit.startsWith(head) && !head.startsWith(source.commit)) {
  console.warn(`Warning: data is at ${head} but data-source.json pins ${source.commit}.`);
}

const t0 = Date.now();
const ds = Dataset.fromDirectory(dataDir);
const { armies, core, manifest } = extractAll(ds, {
  dataRepo: source.repo,
  dataCommit: head,
});

// Validate everything before writing anything.
for (const army of armies) Army.parse(army);
Core.parse(core);
Manifest.parse(manifest);

rmSync(outDir, { recursive: true, force: true });
mkdirSync(join(outDir, 'armies'), { recursive: true });
for (const army of armies) {
  writeFileSync(join(outDir, 'armies', `${army.slug}.json`), JSON.stringify(army));
}
writeFileSync(join(outDir, 'core.json'), JSON.stringify(core));
writeFileSync(join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2));

const units = armies.reduce((n, a) => n + a.units.length, 0);
console.log(
  `Built ${armies.length} armies, ${units} unit entries from aos-data@${head} in ${Date.now() - t0}ms`,
);
if (manifest.warnings.length) {
  console.log(`${manifest.warnings.length} warnings (see generated/manifest.json), first 10:`);
  for (const w of manifest.warnings.slice(0, 10)) console.log(`  - ${w}`);
}
