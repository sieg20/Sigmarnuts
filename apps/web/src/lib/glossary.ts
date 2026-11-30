/** Client-safe glossary lookup (no Node imports). */
export type Glossary = Record<string, { name: string; text: string }>;

/**
 * Find the glossary entry for a keyword or weapon ability as it appears in text,
 * e.g. "Ward (5+)", "Fly", "Crit (Mortal)", "Anti-Hero (+1 Rend)" -> "Anti-X (+1 Rend)".
 */
export function lookupGlossary(g: Glossary, term: string) {
  const key = term
    .trim()
    .toLowerCase()
    .replace(/[\u2010\u2011]/g, '-');
  if (g[key]) return g[key];
  if (/^anti-/.test(key)) return g['anti-x (+1 rend)'];
  if (/^charge \(\+\d+ damage\)$/.test(key)) return g['charge (+1 damage)'];
  return undefined;
}
