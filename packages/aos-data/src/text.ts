/** Helpers for upstream text: slugs, name splitting and rich-text markup. */

export function slugify(s: string): string {
  return s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/['’]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Strip decorative prefixes used upstream to sort catalogues (✦, ❖, þ, ۞) and the [LEGENDS] tag. */
export function cleanName(s: string): string {
  return s
    .replace(/^[^\p{L}\p{N}]+/u, '')
    .replace(/\s*\[LEGENDS\]\s*/gi, ' ')
    .trim();
}

/**
 * Split a unit name for display:
 *   "Celestant-Prime, Hammer of Sigmar" -> ["Celestant-Prime", "Hammer of Sigmar"]
 *   "Lord-Celestant on Dracoth"         -> ["Lord-Celestant", "on Dracoth"]
 *   "Judicators with Skybolt Bows"      -> ["Judicators", "with Skybolt Bows"]
 */
export function splitUnitName(name: string): { title: string; subtitle?: string } {
  const paren = /^(.+?) \((.+)\)$/.exec(name);
  if (paren) return { title: paren[1]!, subtitle: paren[2]! };
  const comma = name.indexOf(', ');
  if (comma > 0) return { title: name.slice(0, comma), subtitle: name.slice(comma + 2) };
  const m = /^(.+?) ((?:on|with|in) .+)$/.exec(name);
  if (m) return { title: m[1]!, subtitle: m[2]! };
  return { title: name };
}

export type RichToken =
  | { type: 'text'; text: string }
  | { type: 'bold'; text: string }
  | { type: 'keyword'; text: string };

/**
 * Tokenise upstream markup. `^^X^^` is a keyword (rendered in small caps), `**X**` is bold.
 * Keywords inside bold (`**^^X^^**`) are emitted as keywords.
 */
export function parseRichText(s: string): RichToken[] {
  const out: RichToken[] = [];
  const re = /\*\*\^\^(.+?)\^\^\*\*|\^\^(.+?)\^\^|\*\*(.+?)\*\*/gs;
  let last = 0;
  for (const m of s.matchAll(re)) {
    if (m.index > last) out.push({ type: 'text', text: s.slice(last, m.index) });
    if (m[1] ?? m[2]) out.push({ type: 'keyword', text: (m[1] ?? m[2])! });
    else out.push({ type: 'bold', text: m[3]! });
    last = m.index + m[0].length;
  }
  if (last < s.length) out.push({ type: 'text', text: s.slice(last) });
  return out;
}

/** Plain text with markup removed (for search indexes, tooltips). */
export function plainText(s: string): string {
  return parseRichText(s)
    .map((t) => t.text)
    .join('');
}
