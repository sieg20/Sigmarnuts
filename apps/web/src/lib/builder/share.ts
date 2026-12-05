/**
 * Share links that need no server: the list itself, compressed, in the link's #fragment (which
 * browsers never send to a server). Opening the link shows the list with "Save to my lists".
 *
 * Only what rebuilds the list is kept: entry ids, counts and nesting. Selection ids are made
 * fresh on the way back in.
 */
import { newId, type Force, type Roster, type Selection } from '@aos/roster';
import { withBase } from '../base-path';

/** Bumped if the packed shape changes; old links keep working while their version is known. */
const VERSION = 1;

type PackedSel = [entryId: string, number: number, children?: PackedSel[]];
type PackedForce = [
  entryId: string,
  catalogueId: string,
  sels: PackedSel[],
  forces?: PackedForce[],
];
interface Packed {
  v: number;
  n: string;
  g: string;
  c: Record<string, number>;
  f: PackedForce[];
}

const packSel = (s: Selection): PackedSel =>
  s.selections.length ? [s.entryId, s.number, s.selections.map(packSel)] : [s.entryId, s.number];
const packForce = (f: Force): PackedForce =>
  f.forces.length
    ? [f.entryId, f.catalogueId, f.selections.map(packSel), f.forces.map(packForce)]
    : [f.entryId, f.catalogueId, f.selections.map(packSel)];

const unpackSel = ([entryId, number, children]: PackedSel): Selection => ({
  id: newId(),
  entryId,
  number,
  selections: (children ?? []).map(unpackSel),
});
const unpackForce = ([entryId, catalogueId, sels, forces]: PackedForce): Force => ({
  id: newId(),
  entryId,
  catalogueId,
  selections: sels.map(unpackSel),
  forces: (forces ?? []).map(unpackForce),
});

async function pipe(
  bytes: Uint8Array<ArrayBuffer>,
  stream: CompressionStream | DecompressionStream,
) {
  const out = new Blob([bytes]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

const toBase64Url = (b: Uint8Array) => {
  let s = '';
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromBase64Url = (s: string) =>
  Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

/** The roster as a short, URL-safe string. */
export async function encodeRoster(r: Roster): Promise<string> {
  const packed: Packed = {
    v: VERSION,
    n: r.name,
    g: r.gameSystemId,
    c: r.costLimits,
    f: r.forces.map(packForce),
  };
  const bytes = new TextEncoder().encode(JSON.stringify(packed));
  return `${VERSION}.${toBase64Url(await pipe(bytes, new CompressionStream('deflate-raw')))}`;
}

/** The roster a share code holds (with new ids). Throws if the code is damaged or unknown. */
export async function decodeRoster(code: string): Promise<Roster> {
  const [version, data] = code.split('.', 2);
  if (Number(version) !== VERSION || !data) throw new Error('This link is from a newer version.');
  const json = new TextDecoder().decode(
    await pipe(fromBase64Url(data), new DecompressionStream('deflate-raw')),
  );
  const p = JSON.parse(json) as Packed;
  if (!Array.isArray(p.f) || !p.f.length) throw new Error('This link holds no list.');
  return {
    id: newId(),
    name: String(p.n ?? 'Shared list'),
    gameSystemId: String(p.g),
    costLimits: p.c ?? {},
    forces: p.f.map(unpackForce),
  };
}

/** The link that opens a share code in this app (on this site). */
export const linkFor = (code: string) => `${location.origin}${withBase('/lists/import')}#${code}`;

/** A link that opens the list in this app (on this site). */
export async function shareLink(r: Roster): Promise<string> {
  return linkFor(await encodeRoster(r));
}

/**
 * The share code in pasted text: a whole share link (from any copy of this app) or the bare code.
 * Null when the text isn't one (then it's a list written out as text).
 */
export function codeFromLink(text: string): string | null {
  const t = text.trim();
  if (/\s/.test(t)) return null;
  return /(?:^|#)(\d+\.[A-Za-z0-9_-]{8,})$/.exec(t)?.[1] ?? null;
}
