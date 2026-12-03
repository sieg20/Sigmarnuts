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
 *          roster/                engine data for the list builder (browser): the game system
 *                                 and one self-contained bundle per army, by catalogue id
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bundleCatalogue, compactFile, stripForEngine, type BsFile } from '@aos/bsdata';
import { loadDataset } from '@aos/bsdata/node';
import { Catalog, createRoster, evaluate, forceChoices } from '@aos/roster';
import { extractAll } from './extract/index.ts';
import { Army, Core, Manifest, RosterIndex } from './schema.ts';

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
const ds = loadDataset(dataDir);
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

// List builder engine data. Path to Glory isn't built yet, so its catalogues are left out
// (they link to every faction library and would bloat every bundle).
const skip = (f: BsFile) => /Path to Glory/.test(f.name);
const rosterDir = join(outDir, 'roster');
mkdirSync(rosterDir, { recursive: true });
const writePacked = (name: string, f: BsFile) =>
  writeFileSync(join(rosterDir, `${name}.json`), JSON.stringify(compactFile(f)));
writePacked('gamesystem', stripForEngine(ds.gameSystem));
const ror = ds.catalogues.find((c) => /Regiments of Renown/.test(c.name));
for (const id of manifest.armies.map((a) => a.id)) {
  writePacked(id, bundleCatalogue(ds, id, { skip }));
}
const rorBundle = ror ? bundleCatalogue(ds, ror.id, { skip }) : undefined;
if (rorBundle) writePacked(rorBundle.id, rorBundle);
// Battle packs a new list can use: visible top-level forces with child forces (not Path to Glory).
const battlePacks = ds.gameSystem.forceEntries
  .filter((f) => !f.hidden && f.forceEntryLinks.length > 0 && !/Path to Glory/.test(f.name))
  .map((f) => ({ id: f.id, name: f.name.replace(/^[^\p{L}\p{N}]+/u, '').trim() }));
// A child force draws its units from the Regiments of Renown catalogue when that catalogue's
// entries refer to it (each regiment's units are only shown inside its own force); otherwise
// from the army. Only the engine-relevant part counts: the full catalogue also mentions the
// Regiment force in profile text modifiers.
const rorText = rorBundle ? JSON.stringify(rorBundle) : '';
const rorForces = ds.gameSystem.forceEntries
  .filter((f) => !f.forceEntryLinks.length && rorText.includes(`"${f.id}"`))
  .map((f) => f.id);
// Which battle packs let each army add a force (a Regiment...): the packs whitelist armies.
const engine = new Catalog(ds);
const battlePacksByArmy = Object.fromEntries(
  manifest.armies.map((a) => [
    a.id,
    battlePacks
      .filter((p) => {
        const r = createRoster(engine, {
          name: '',
          catalogueId: a.id,
          forceEntryId: p.id,
          costLimits: {},
        });
        return forceChoices(evaluate(engine, r).ev, r.forces[0]!.id).length > 0;
      })
      .map((p) => p.id),
  ]),
);
writeFileSync(
  join(rosterDir, 'index.json'),
  JSON.stringify(
    RosterIndex.parse({
      gameSystemId: ds.gameSystem.id,
      regimentsOfRenownId: ror?.id ?? null,
      battlePacks,
      regimentOfRenownForces: rorForces,
      battlePacksByArmy,
    }),
  ),
);

const units = armies.reduce((n, a) => n + a.units.length, 0);
console.log(
  `Built ${armies.length} armies, ${units} unit entries from aos-data@${head} in ${Date.now() - t0}ms`,
);
if (manifest.warnings.length) {
  console.log(`${manifest.warnings.length} warnings (see generated/manifest.json), first 10:`);
  for (const w of manifest.warnings.slice(0, 10)) console.log(`  - ${w}`);
}
