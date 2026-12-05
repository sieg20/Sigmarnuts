import { describe, expect, it } from 'vitest';
import { diffData, formatChanges, type DataSnapshot } from '../src/diff.ts';
import type { Army, Core, Unit } from '../src/schema.ts';

const unit = (over: Partial<Unit> = {}): Unit => ({
  id: 'u1',
  slug: 'liberators',
  name: 'Liberators',
  title: 'Liberators',
  points: 90,
  role: 'INFANTRY',
  keywords: ['INFANTRY'],
  tags: [],
  legends: false,
  unique: false,
  stats: { move: '5"', health: '2', save: '3+', control: '1' },
  weapons: [],
  abilities: [],
  models: [],
  unitSize: 5,
  notes: [],
  conditional: false,
  regimentOptions: [],
  ...over,
});

const army = (units: Unit[]): Army => ({
  id: 'a',
  slug: 'sce',
  name: 'SCE',
  kind: 'faction',
  legends: false,
  revision: 1,
  battleTraits: [],
  formations: [],
  enhancements: [],
  spellLores: [],
  prayerLores: [],
  manifestationLores: [],
  units,
});

const core: Core = {
  battlePacks: [],
  coreAbilities: { source: '', notes: [], season: { name: '', battlePacks: [] }, abilities: [] },
  keywordAbilities: [],
  rules: [],
  battleTacticCards: [],
  manifestationLores: [],
  manifestations: [],
  regimentsOfRenown: [],
  units: [],
};

const snap = (units: Unit[]): DataSnapshot => ({ armies: [army(units)], core });

describe('diffData', () => {
  it('reports nothing for identical data', () => {
    expect(diffData(snap([unit()]), snap([unit()]))).toEqual([]);
  });

  it('reports points, stats and added/removed units', () => {
    const changes = diffData(
      snap([unit(), unit({ id: 'u2', name: 'Old Unit' })]),
      snap([
        unit({ points: 100, stats: { move: '5"', health: '3', save: '3+', control: '1' } }),
        unit({ id: 'u3', name: 'New Unit' }),
      ]),
    );
    expect(changes.map((c) => [c.kind, c.subject, c.before, c.after])).toEqual([
      ['points', 'Liberators', 90, 100],
      [
        'stats',
        'Liberators',
        'move 5", health 2, save 3+, control 1',
        'move 5", health 3, save 3+, control 1',
      ],
      ['unit-added', 'New Unit', undefined, 90],
      ['unit-removed', 'Old Unit', 90, undefined],
    ]);
  });

  it('formats changes as markdown grouped by army', () => {
    const md = formatChanges(diffData(snap([unit()]), snap([unit({ points: 100 })])), 'T');
    expect(md).toContain('## sce');
    expect(md).toContain('- **Liberators**: points: 90 → 100');
  });
});
