import { getAllArmies, getCore } from '@/lib/data';
import type { SearchDoc } from '@/lib/search';

export const dynamic = 'force-static';

/** Static search index, fetched by the Ctrl+K dialog the first time it opens. */
export function GET() {
  const docs: SearchDoc[] = [];
  const armies = getAllArmies();
  const seenUnits = new Set<string>();
  // Base factions first so a unit's main entry points at its own faction.
  const ordered = [...armies].sort(
    (a, b) => Number(a.kind !== 'faction') - Number(b.kind !== 'faction'),
  );

  for (const a of ordered) {
    docs.push({
      id: `army:${a.slug}`,
      n: a.name,
      t: a.kind === 'faction' ? 'Faction' : 'Army of Renown',
      s: a.grandAlliance ?? '',
      u: `/army/${a.slug}`,
    });
    for (const u of a.units) {
      if (seenUnits.has(u.id)) continue;
      seenUnits.add(u.id);
      docs.push({
        id: `unit:${a.slug}:${u.slug}`,
        n: u.name,
        t: u.role === 'MANIFESTATION' ? 'Manifestation' : 'Warscroll',
        s: a.name,
        u: `/army/${a.slug}/unit/${u.slug}`,
        k: u.keywords.join(' '),
        x: u.abilities.map((ab) => ab.name).join(' | '),
      });
    }
    if (a.kind !== 'faction') continue;
    const options = [
      ...a.formations.map((o) => ['Formation', o, 'formations'] as const),
      ...a.enhancements.flatMap((t) =>
        t.groups.flatMap((g) =>
          g.options.map((o) => [t.name.replace(/s$/, ''), o, 'enhancements'] as const),
        ),
      ),
      ...[...a.spellLores, ...a.prayerLores, ...a.manifestationLores].map(
        (o) => ['Lore', o, 'lores'] as const,
      ),
    ];
    for (const [type, o, anchor] of options) {
      docs.push({
        id: `opt:${a.slug}:${o.id}`,
        n: o.name,
        t: type,
        s: a.name,
        u: `/army/${a.slug}#${anchor}`,
        x: o.abilities.map((ab) => ab.name).join(' | '),
      });
    }
  }

  const core = getCore();
  for (const { group, ability: a } of core.coreAbilities.abilities)
    docs.push({
      id: a.id,
      n: a.name,
      t:
        group === 'command'
          ? 'Command'
          : group === 'magic'
            ? 'Core ability (magic)'
            : group === 'season'
              ? 'Season rule'
              : 'Core ability',
      s: a.timing?.raw ?? 'Core rules',
      u: `/rules#${a.id.replace(':', '-')}`,
      x: a.effect,
    });
  for (const r of core.rules)
    docs.push({ id: `rule:${r.id}`, n: r.name, t: 'Rule', s: 'Core rules', u: '/rules#glossary' });
  for (const c of core.battleTacticCards)
    docs.push({
      id: `bt:${c.id}`,
      n: c.name,
      t: 'Battle Tactic',
      s: c.battlePacks.join(', '),
      u: '/rules#battle-tactics',
      x: c.tiers.map((t) => t.title).join(' | '),
    });
  for (const r of core.regimentsOfRenown)
    docs.push({
      id: `ror:${r.slug}`,
      n: r.name,
      t: 'Regiment of Renown',
      s: `${r.points ?? '?'} pts`,
      u: `/rules/regiments-of-renown#${r.slug}`,
      x: r.units.map((u) => u.name).join(' | '),
    });
  for (const l of core.manifestationLores)
    docs.push({
      id: `ml:${l.id}`,
      n: l.name,
      t: 'Lore',
      s: 'Universal manifestations',
      u: '/rules#manifestations',
      x: l.manifestations.join(' | '),
    });

  for (const u of [...core.manifestations, ...core.units])
    docs.push({
      id: `core-unit:${u.slug}`,
      n: u.name,
      t: u.role === 'MANIFESTATION' ? 'Manifestation' : 'Warscroll',
      s: 'Core',
      u: `/rules/unit/${u.slug}`,
      k: u.keywords.join(' '),
      x: u.abilities.map((ab) => ab.name).join(' | '),
    });

  return Response.json(docs);
}
