/** Node-only helpers (filesystem). Kept apart so `Dataset` can be bundled for the browser. */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Dataset } from './dataset.ts';
import { parseBsXml } from './parse.ts';
import type { Catalogue, GameSystem } from './types.ts';

/** Load every `.gst` / `.cat` in a directory. */
export function loadDataset(dir: string): Dataset {
  const names = readdirSync(dir).filter((n) => n.endsWith('.gst') || n.endsWith('.cat'));
  const files = names.map((n) => parseBsXml(readFileSync(join(dir, n), 'utf8'), n));
  const systems = files.filter((f): f is GameSystem => f.kind === 'gameSystem');
  if (systems.length !== 1) throw new Error(`Expected one .gst in ${dir}, found ${systems.length}`);
  const catalogues = files.filter((f): f is Catalogue => f.kind === 'catalogue');
  return new Dataset(systems[0]!, catalogues);
}
