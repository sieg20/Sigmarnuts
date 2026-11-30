/**
 * Compare two builds of the app data (e.g. two upstream commits) and list what changed.
 * Pure functions: used by the `data:diff` CLI and, later, by "points changed" alerts in the app.
 */
import { plainText } from './text.ts';
import type { Ability, Army, Core, Option, Unit, Weapon } from './schema.ts';

export type ChangeKind =
  | 'army-added'
  | 'army-removed'
  | 'unit-added'
  | 'unit-removed'
  | 'points'
  | 'stats'
  | 'weapon'
  | 'ability'
  | 'keywords'
  | 'option-points'
  | 'option-added'
  | 'option-removed'
  | 'regiment-options'
  | 'ror-points';

export interface Change {
  kind: ChangeKind;
  /** Army slug, or "core" for core content. */
  army: string;
  /** Unit / option / regiment name the change is about. */
  subject: string;
  detail: string;
  before?: string | number;
  after?: string | number;
}

export interface DataSnapshot {
  armies: Army[];
  core: Core;
}

const fmtStats = (u: Unit) =>
  Object.entries(u.stats)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `${k} ${v}`)
    .join(', ');

const fmtWeapon = (w: Weapon) =>
  [
    w.range && `Rng ${w.range}`,
    `A ${w.attacks}`,
    `Hit ${w.hit}`,
    `Wnd ${w.wound}`,
    `Rnd ${w.rend}`,
    `Dmg ${w.damage}`,
    w.abilities.length && w.abilities.join(', '),
  ]
    .filter(Boolean)
    .join(' | ');

const abilityText = (a: Ability) =>
  plainText([a.timing?.raw, a.declare, a.effect, a.castingValue, a.chantingValue].join('\n'));

const fmtRegiment = (u: Unit) =>
  u.regimentOptions
    .map((o) => `${o.max === undefined ? 'Any' : `0-${o.max}`} ${o.name}`)
    .sort()
    .join(', ');

function byKey<T>(items: T[], key: (t: T) => string): Map<string, T> {
  const m = new Map<string, T>();
  for (const i of items) if (!m.has(key(i))) m.set(key(i), i);
  return m;
}

function diffUnit(army: string, a: Unit, b: Unit, out: Change[]): void {
  const subject = b.name;
  if (a.points !== b.points) {
    out.push({
      kind: 'points',
      army,
      subject,
      detail: 'points',
      before: a.points,
      after: b.points,
    });
  }
  if (fmtStats(a) !== fmtStats(b)) {
    out.push({
      kind: 'stats',
      army,
      subject,
      detail: 'stats',
      before: fmtStats(a),
      after: fmtStats(b),
    });
  }
  const aw = byKey(a.weapons, (w) => w.name);
  const bw = byKey(b.weapons, (w) => w.name);
  for (const [name, w] of bw) {
    const old = aw.get(name);
    if (!old)
      out.push({
        kind: 'weapon',
        army,
        subject,
        detail: `weapon added: ${name}`,
        after: fmtWeapon(w),
      });
    else if (fmtWeapon(old) !== fmtWeapon(w))
      out.push({
        kind: 'weapon',
        army,
        subject,
        detail: `weapon changed: ${name}`,
        before: fmtWeapon(old),
        after: fmtWeapon(w),
      });
  }
  for (const name of aw.keys())
    if (!bw.has(name))
      out.push({ kind: 'weapon', army, subject, detail: `weapon removed: ${name}` });

  diffAbilities(army, subject, a.abilities, b.abilities, out);

  const ak = [...a.keywords].sort().join(', ');
  const bk = [...b.keywords].sort().join(', ');
  if (ak !== bk)
    out.push({ kind: 'keywords', army, subject, detail: 'keywords', before: ak, after: bk });

  if (fmtRegiment(a) !== fmtRegiment(b)) {
    out.push({
      kind: 'regiment-options',
      army,
      subject,
      detail: 'regiment options',
      before: fmtRegiment(a),
      after: fmtRegiment(b),
    });
  }
}

function diffAbilities(
  army: string,
  subject: string,
  a: Ability[],
  b: Ability[],
  out: Change[],
): void {
  const aa = byKey(a, (x) => x.name);
  const ba = byKey(b, (x) => x.name);
  for (const [name, ab] of ba) {
    const old = aa.get(name);
    if (!old)
      out.push({
        kind: 'ability',
        army,
        subject,
        detail: `ability added: ${name}`,
        after: abilityText(ab),
      });
    else if (abilityText(old) !== abilityText(ab))
      out.push({
        kind: 'ability',
        army,
        subject,
        detail: `ability changed: ${name}`,
        before: abilityText(old),
        after: abilityText(ab),
      });
  }
  for (const name of aa.keys())
    if (!ba.has(name))
      out.push({ kind: 'ability', army, subject, detail: `ability removed: ${name}` });
}

function diffOptions(army: string, label: string, a: Option[], b: Option[], out: Change[]): void {
  const ao = byKey(a, (o) => o.name);
  const bo = byKey(b, (o) => o.name);
  for (const [name, o] of bo) {
    const old = ao.get(name);
    if (!old) {
      out.push({ kind: 'option-added', army, subject: name, detail: `${label} added` });
      continue;
    }
    if ((old.points ?? 0) !== (o.points ?? 0)) {
      out.push({
        kind: 'option-points',
        army,
        subject: name,
        detail: `${label} points`,
        before: old.points ?? 0,
        after: o.points ?? 0,
      });
    }
    diffAbilities(army, `${label}: ${name}`, old.abilities, o.abilities, out);
  }
  for (const name of ao.keys())
    if (!bo.has(name))
      out.push({ kind: 'option-removed', army, subject: name, detail: `${label} removed` });
}

const allOptions = (army: Army): Option[] => [
  ...army.formations,
  ...army.enhancements.flatMap((t) => t.groups.flatMap((g) => g.options)),
  ...army.spellLores,
  ...army.prayerLores,
  ...army.manifestationLores,
];

export function diffData(before: DataSnapshot, after: DataSnapshot): Change[] {
  const out: Change[] = [];
  const aArmies = byKey(before.armies, (a) => a.slug);
  const bArmies = byKey(after.armies, (a) => a.slug);

  for (const [slug, army] of bArmies) {
    const old = aArmies.get(slug);
    if (!old) {
      out.push({ kind: 'army-added', army: slug, subject: army.name, detail: 'army added' });
      continue;
    }
    // Match units by upstream id (stable), falling back to name.
    const aUnits = byKey(old.units, (u) => u.id);
    const aByName = byKey(old.units, (u) => u.name);
    const matched = new Set<Unit>();
    for (const u of army.units) {
      const prev = aUnits.get(u.id) ?? aByName.get(u.name);
      if (!prev) {
        out.push({
          kind: 'unit-added',
          army: slug,
          subject: u.name,
          detail: 'unit added',
          after: u.points,
        });
        continue;
      }
      matched.add(prev);
      diffUnit(slug, prev, u, out);
    }
    for (const u of old.units)
      if (!matched.has(u))
        out.push({
          kind: 'unit-removed',
          army: slug,
          subject: u.name,
          detail: 'unit removed',
          before: u.points,
        });

    diffAbilities(slug, 'Battle traits', old.battleTraits, army.battleTraits, out);
    diffOptions(slug, 'option', allOptions(old), allOptions(army), out);
  }
  for (const [slug, army] of aArmies)
    if (!bArmies.has(slug))
      out.push({ kind: 'army-removed', army: slug, subject: army.name, detail: 'army removed' });

  const aRor = byKey(before.core.regimentsOfRenown, (r) => r.slug);
  for (const r of after.core.regimentsOfRenown) {
    const old = aRor.get(r.slug);
    if (old && old.points !== r.points)
      out.push({
        kind: 'ror-points',
        army: 'core',
        subject: r.name,
        detail: 'Regiment of Renown points',
        before: old.points,
        after: r.points,
      });
  }
  return out;
}

/** Render changes as Markdown, grouped by army. */
export function formatChanges(changes: Change[], title: string): string {
  if (!changes.length) return `# ${title}\n\nNo changes.\n`;
  const lines = [`# ${title}`, '', `${changes.length} changes.`, ''];
  const byArmy = new Map<string, Change[]>();
  for (const c of changes) byArmy.set(c.army, [...(byArmy.get(c.army) ?? []), c]);
  for (const [army, list] of [...byArmy].sort(([a], [b]) => a.localeCompare(b))) {
    lines.push(`## ${army}`, '');
    for (const c of list) {
      const flat = (v: string | number | undefined) =>
        v === undefined ? '(none)' : String(v).replace(/\s+/g, ' ').trim();
      const hasDelta = c.before !== undefined || c.after !== undefined;
      const long = flat(c.before).length + flat(c.after).length > 80;
      if (!hasDelta) lines.push(`- **${c.subject}**: ${c.detail}`);
      else if (!long)
        lines.push(`- **${c.subject}**: ${c.detail}: ${flat(c.before)} → ${flat(c.after)}`);
      else {
        lines.push(`- **${c.subject}**: ${c.detail}`);
        lines.push(`  - Before: ${flat(c.before)}`, `  - After: ${flat(c.after)}`);
      }
    }
    lines.push('');
  }
  return lines.join('\n');
}
