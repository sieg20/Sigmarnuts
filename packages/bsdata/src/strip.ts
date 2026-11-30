/**
 * Reduce parsed files to what the roster engine needs, and pack them small for the browser.
 *
 * - `stripForEngine`: drop rules text, profiles and publications (the display model has them).
 * - `compactFile` / `hydrateFile`: drop empty lists and `hidden: false` for transport, and put
 *   them back on load so the objects match the types again.
 */
import { CONTAINERS, LISTS } from './shape.ts';
import type { BsFile } from './types.ts';

/** Lists the engine never reads: emptied (not removed) so the shape still matches the types. */
const EMPTY = new Set([
  'profiles',
  'rules',
  'infoLinks',
  'infoGroups',
  'sharedProfiles',
  'sharedRules',
  'sharedInfoGroups',
  'publications',
  'profileTypes',
]);

/** Text and bookkeeping attributes the engine never reads. */
const DROP = new Set(['comment', 'page', 'publicationId', 'description', 'readme', 'alias']);

function strip(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(strip);
  if (value === null || typeof value !== 'object') return value;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value)) {
    if (DROP.has(k)) continue;
    if (EMPTY.has(k)) out[k] = [];
    else if (k === 'modifiers' && Array.isArray(v)) {
      // Modifiers aimed at profiles (characteristics) only matter for display.
      out[k] = v.filter((m: { affects?: string }) => !m.affects?.includes('profiles')).map(strip);
    } else out[k] = strip(v);
  }
  return out;
}

export function stripForEngine<T extends BsFile>(file: T): T {
  return strip(file) as T;
}

function compact(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(compact);
  if (value === null || typeof value !== 'object') return value;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value)) {
    if (Array.isArray(v) && v.length === 0) continue;
    if (k === 'hidden' && v === false) continue;
    out[k] = compact(v);
  }
  return out;
}

/** Smaller JSON for transport. Undo with `hydrateFile`. */
export function compactFile(file: BsFile): unknown {
  return compact(file);
}

function hydrate(value: unknown, tag: string): unknown {
  if (Array.isArray(value)) return value.map((v) => hydrate(v, tag));
  if (value === null || typeof value !== 'object') return value;
  const node = value as Record<string, unknown>;
  for (const [k, v] of Object.entries(node)) {
    const itemTag = CONTAINERS[k];
    if (itemTag && Array.isArray(v)) node[k] = v.map((x) => hydrate(x, itemTag));
  }
  for (const list of LISTS[tag] ?? []) if (node[list] === undefined) node[list] = [];
  if ('id' in node && node.hidden === undefined) node.hidden = false;
  return node;
}

/** Restore a file packed with `compactFile` (mutates and returns it). */
export function hydrateFile<T extends BsFile = BsFile>(packed: unknown): T {
  const f = packed as Record<string, unknown>;
  return hydrate(f, f.kind as string) as T;
}
