import { XMLParser } from 'fast-xml-parser';
import { CONTAINERS, ITEM_TAGS, LISTS } from './shape.ts';
import type { BsFile } from './types.ts';

/** Elements whose text content is their value. */
const TEXT_VALUE_TAGS = new Set(['characteristic', 'attribute']);

/** Attributes converted to numbers. `modifier.value` is deliberately excluded. */
const NUMERIC_ATTRS = new Set([
  'value',
  'repeats',
  'sortIndex',
  'revision',
  'gameSystemRevision',
  'defaultCostLimit',
]);

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '',
  textNodeName: '#text',
  parseAttributeValue: false,
  parseTagValue: false,
  trimValues: true,
  ignoreDeclaration: true,
  processEntities: true,
  htmlEntities: true,
  isArray: (name, _jpath, _isLeaf, isAttribute) => !isAttribute && ITEM_TAGS.has(name),
});

/** Decode stray entities, normalise non-breaking spaces and line endings. */
export function normaliseText(s: string): string {
  return s
    .replace(/\u00a0/g, ' ')
    .replace(/[\u2010\u2011]/g, '-') // (non-breaking) hyphens -> ASCII hyphen
    .replace(/\r\n?/g, '\n')
    .trim();
}

function textOf(v: unknown): string {
  if (v == null) return '';
  if (typeof v === 'string') return normaliseText(v);
  if (typeof v === 'object' && '#text' in (v as Record<string, unknown>)) {
    return normaliseText(String((v as Record<string, unknown>)['#text']));
  }
  return '';
}

function coerceAttr(tag: string, key: string, v: string): unknown {
  if (tag === 'modifier' && key === 'value') return normaliseText(v);
  if (v === 'true') return true;
  if (v === 'false') return false;
  if (NUMERIC_ATTRS.has(key)) {
    const n = Number(v);
    return Number.isFinite(n) ? n : v;
  }
  return key === 'name' ? normaliseText(v) : v;
}

function convert(tag: string, raw: unknown): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const node = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;

  for (const [key, v] of Object.entries(node)) {
    if (key === '#text') continue;
    // An attribute can share a container's name: `<repeat repeats="1">` has a `repeats`
    // attribute, while `<modifier>` has a `<repeats>` container. A string value is an attribute
    // unless this element has such a container (empty containers like `<entryLinks/>` are "").
    const isAttr = typeof v === 'string' && v !== '' && !(LISTS[tag] ?? []).includes(key);
    const itemTag = isAttr ? undefined : CONTAINERS[key];
    if (itemTag) {
      const items =
        typeof v === 'object' && v !== null ? (v as Record<string, unknown>)[itemTag] : [];
      out[key] = ((items as unknown[]) ?? []).map((item) => convert(itemTag, item));
    } else if (key === 'alias') {
      out.alias = (v as unknown[]).map(textOf);
    } else if (key === 'description' || key === 'comment' || key === 'readme') {
      out[key] = textOf(v);
    } else if (typeof v === 'string') {
      out[key] = coerceAttr(tag, key, v);
    } else {
      // Unknown child element: keep it raw so nothing is silently lost.
      out[key] = v;
    }
  }

  if (TEXT_VALUE_TAGS.has(tag)) out.value = textOf(node['#text'] ?? '');
  if (tag === 'rule' && out.description === undefined) out.description = '';
  for (const list of LISTS[tag] ?? []) if (out[list] === undefined) out[list] = [];
  if (out.hidden === undefined && 'id' in out) out.hidden = false;
  return out;
}

/** Parse one `.gst` or `.cat` XML document. */
export function parseBsXml(xml: string, fileName: string): BsFile {
  const doc = xmlParser.parse(xml) as Record<string, unknown>;
  const kind = 'gameSystem' in doc ? 'gameSystem' : 'catalogue';
  const root = doc[kind];
  if (!root) throw new Error(`${fileName}: not a BattleScribe gameSystem or catalogue`);
  const file = convert(kind, root);
  file.kind = kind;
  file.fileName = fileName;
  file.library ??= false;
  return file as unknown as BsFile;
}
