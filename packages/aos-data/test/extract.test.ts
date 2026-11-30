/**
 * Integration tests against the real upstream data (pinned in data-source.json).
 * Skipped when the data has not been fetched (`npm run data:fetch`).
 *
 * Expected values were checked against sigdex.io and the published warscrolls on 2026-11-30.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { Dataset } from '@aos/bsdata';
import { extractAll } from '../src/extract/index.ts';
import { Army, Core, Manifest } from '../src/schema.ts';

const repoRoot = resolve(import.meta.dirname, '../../..');
const source = JSON.parse(readFileSync(join(repoRoot, 'data-source.json'), 'utf8'));
const dataDir = join(repoRoot, source.dir);
const hasData = existsSync(dataDir);

describe.skipIf(!hasData)('extractAll (real data)', () => {
  let armies: Army[];
  let manifest: Manifest;
  let core: Core;
  const army = (slug: string) => {
    const a = armies.find((x) => x.slug === slug);
    if (!a) throw new Error(`army ${slug} not found`);
    return a;
  };
  const unit = (armySlug: string, name: string) => {
    const u = army(armySlug).units.find((x) => x.name === name);
    if (!u) throw new Error(`unit ${name} not found in ${armySlug}`);
    return u;
  };

  beforeAll(() => {
    const ds = Dataset.fromDirectory(dataDir);
    ({ armies, core, manifest } = extractAll(ds, { dataRepo: source.repo, dataCommit: 'test' }));
  });

  it('produces schema-valid output with no warnings', () => {
    for (const a of armies) expect(() => Army.parse(a)).not.toThrow();
    expect(() => Core.parse(core)).not.toThrow();
    expect(() => Manifest.parse(manifest)).not.toThrow();
    expect(manifest.warnings).toEqual([]);
  });

  it('finds all 27 base factions', () => {
    const factions = armies.filter((a) => a.kind === 'faction');
    expect(factions).toHaveLength(27);
    for (const f of factions) {
      expect(f.units.length, f.name).toBeGreaterThan(5);
      expect(f.battleTraits.length, f.name).toBeGreaterThan(0);
      expect(f.grandAlliance, f.name).toBeDefined();
    }
  });

  it('gives every army units and a parent for Armies of Renown', () => {
    const slugs = new Set(armies.map((a) => a.slug));
    for (const a of armies) {
      expect(a.units.length, a.name).toBeGreaterThan(0);
      if (a.kind === 'armyOfRenown') expect(slugs.has(a.parent!), a.name).toBe(true);
    }
  });

  it('gives every unit stats, a slug and (unless terrain/manifestation) a weapon', () => {
    for (const a of armies) {
      const slugs = new Set<string>();
      for (const u of a.units) {
        expect(u.slug, `${a.slug}/${u.name}`).toMatch(/^[a-z0-9-]+$/);
        expect(slugs.has(u.slug), `duplicate slug ${a.slug}/${u.slug}`).toBe(false);
        slugs.add(u.slug);
        if (u.role !== 'FACTION TERRAIN')
          expect(u.stats.health, `${a.slug}/${u.name}`).toBeTruthy();
        for (const w of u.weapons)
          for (const ab of w.abilities) expect(ab, `${a.slug}/${u.name}`).not.toMatch(/[*^‑]/);
        if (!['FACTION TERRAIN', 'MANIFESTATION'].includes(u.role))
          expect(u.weapons.length, `${a.slug}/${u.name}`).toBeGreaterThan(0);
      }
    }
  });

  it('extracts Gardus Steel Soul like the published warscroll', () => {
    const g = unit('stormcast-eternals', 'Gardus Steel Soul');
    expect(g).toMatchObject({
      points: 160,
      role: 'HERO',
      unique: true,
      ward: '5+',
      legends: false,
      stats: { move: '5"', health: '6', save: '3+', control: '2' },
      unitSize: 1,
      models: [{ name: 'Gardus Steel Soul', min: 1, max: 1, baseSize: '50mm' }],
    });
    expect(g.weapons).toEqual([
      expect.objectContaining({
        name: 'Sigmarite Runeblade and Warhammer',
        type: 'melee',
        attacks: '5',
        hit: '3+',
        wound: '3+',
        rend: '1',
        damage: '2',
        abilities: ['Crit (Auto-wound)'],
      }),
    ]);
    expect(g.abilities.map((a) => a.name)).toEqual(['Aura of Purity', 'Saintly Assault']);
    expect(g.abilities[1]!.timing).toMatchObject({
      phase: 'charge',
      player: 'you',
      frequency: 'oncePerBattle',
    });
  });

  it('flags Legends units and keeps wizard levels', () => {
    const astreia = unit('stormcast-eternals', 'Astreia Solbright');
    expect(astreia.legends).toBe(true);
    expect(astreia.wizard).toBe(1);
    expect(unit('stormcast-eternals', 'Liberators')).toMatchObject({ points: 90, unitSize: 5 });
  });

  it('extracts faction rules: traits, formations, enhancements, lores', () => {
    const sce = army('stormcast-eternals');
    expect(sce.battleTraits.map((a) => a.name)).toContain('Scions of the Storm');
    expect(new Set(sce.battleTraits.map((a) => a.id)).size).toBe(sce.battleTraits.length);
    expect(sce.formations.map((f) => f.name)).toContain('Thunderhead Host');
    const traits = sce.enhancements.find((t) => t.name === 'Heroic Traits')!;
    const azyr = traits.groups.find((g) => g.name === 'Aspects of Azyr')!;
    expect(azyr.options.map((o) => o.name)).toEqual([
      'Staunch Defender',
      'Envoy of the Heavens',
      'Shock and Awe',
    ]);
    expect(azyr.options.every((o) => !o.conditional)).toBe(true);
    expect(sce.spellLores.map((l) => l.name)).toEqual(['Lore of the Storm']);
    expect(sce.manifestationLores[0]!.manifestations).toContain('Everblaze Comet');
    expect(sce.units.some((u) => u.name === 'Everblaze Comet' && u.role === 'MANIFESTATION')).toBe(
      true,
    );
  });

  it('pulls imported content into Armies of Renown (Big Waaagh!)', () => {
    const bw = army('ironjawz-big-waaagh');
    expect(bw.kind).toBe('armyOfRenown');
    expect(bw.parent).toBe('ironjawz');
    expect(bw.units.length).toBeGreaterThan(20);
    expect(bw.battleTraits.length).toBeGreaterThan(0);
  });

  it('extracts regiment options for leaders', () => {
    const fmt = (name: string) =>
      unit('stormcast-eternals', name)
        .regimentOptions.map((o) => `${o.max === undefined ? 'Any' : `0-${o.max}`} ${o.name}`)
        .sort();
    expect(fmt('Gardus Steel Soul')).toEqual([
      '0-1 Gryph-hounds',
      '0-1 Stormcast Exemplar',
      'Any WARRIOR CHAMBER',
    ]);
    expect(fmt('Lord-Celestant on Stardrake')).toContain('Any STORMCAST ETERNALS');
    expect(unit('stormcast-eternals', 'Liberators').regimentOptions).toEqual([]);

    // Nearly every faction hero can lead a regiment.
    const heroes = armies
      .filter((a) => a.kind === 'faction')
      .flatMap((a) => a.units)
      .filter((u) => u.keywords.includes('HERO') && u.role !== 'MANIFESTATION');
    const withOptions = heroes.filter((u) => u.regimentOptions.length > 0);
    expect(withOptions.length / heroes.length).toBeGreaterThan(0.95);
  });

  it('extracts core rules', () => {
    expect(core.battlePacks.map((p) => p.slug)).toContain('generals-handbook-2026-27');
    const ward = core.keywordAbilities.find((k) => k.ability.name === 'Ward Save')!;
    expect(ward.keywords).toContain('WARD (5+)');
    expect(core.rules.find((r) => r.name === 'Crit (Mortal)')?.category).toBe('weapon');
    expect(core.rules.find((r) => r.name === 'Cover')?.category).toBe('terrain');
  });

  it('extracts battle tactic cards per battle pack', () => {
    expect(core.battleTacticCards).toHaveLength(12);
    const card = core.battleTacticCards.find((c) => c.name === 'Master the Paths')!;
    expect(card.battlePacks).toEqual(['generals-handbook-2025-26']);
    expect(card.tiers.map((t) => [t.tier, t.title])).toEqual([
      ['Affray', 'Cut Off The Head'],
      ['Strike', 'Seize the Paths'],
      ['Domination', 'Envelop and Strangle'],
    ]);
    const current = core.battleTacticCards.filter((c) =>
      c.battlePacks.includes('generals-handbook-2026-27'),
    );
    expect(current).toHaveLength(6);
  });

  it('extracts universal manifestation lores', () => {
    const lore = core.manifestationLores.find((l) => l.name === 'Morbid Conjuration')!;
    expect(lore.manifestations).toContain('Purple Sun of Shyish');
    expect(
      core.manifestations.find((m) => m.name === 'Purple Sun of Shyish')?.stats.banishment,
    ).toBeTruthy();
  });

  it('extracts Regiments of Renown with points, abilities and units', () => {
    expect(core.regimentsOfRenown.length).toBeGreaterThan(70);
    const bt = core.regimentsOfRenown.find((r) => r.name === 'The Blacktalons')!;
    expect(bt.points).toBe(320);
    expect(bt.abilities.map((a) => a.name)).toContain('Justice Will Be Served');
    expect(bt.units.map((u) => u.name)).toContain('Neave Blacktalon');
    expect(core.regimentsOfRenown.find((r) => r.name === 'Gotrek Gurnisson')?.points).toBe(270);
    // Every RoR unit has a warscroll somewhere.
    const coreIds = new Set(core.units.map((u) => u.id));
    for (const r of core.regimentsOfRenown)
      for (const u of r.units)
        expect(!!u.army || coreIds.has(u.id), `${r.name}/${u.name}`).toBe(true);
  });
});
