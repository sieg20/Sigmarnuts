import { describe, expect, it } from 'vitest';
import { formatRegimentOption, formatRend, titleCase } from '../src/lib/format';
import { lookupGlossary, type Glossary } from '../src/lib/glossary';

const g: Glossary = {
  'anti-x (+1 rend)': { name: 'Anti-X (+1 Rend)', text: '...' },
  'charge (+1 damage)': { name: 'Charge (+1 Damage)', text: '...' },
  'crit (mortal)': { name: 'Crit (Mortal)', text: '...' },
  'ward (5+)': { name: 'Ward Save', text: '...' },
  'shoot in combat': { name: 'Shoot In Combat', text: '...' },
};

describe('lookupGlossary', () => {
  it.each([
    ['Crit (Mortal)', 'Crit (Mortal)'],
    ['WARD (5+)', 'Ward Save'],
    ['Anti-Hero (+1 Rend)', 'Anti-X (+1 Rend)'],
    ['Anti\u2011Cavalry (+1 Rend)', 'Anti-X (+1 Rend)'],
    ['Anti-Cavalry +1 Rend)', 'Anti-X (+1 Rend)'],
    ['Shoot in Combat', 'Shoot In Combat'],
  ])('%s', (term, name) => {
    expect(lookupGlossary(g, term)?.name).toBe(name);
  });

  it('returns undefined for unknown terms', () => {
    expect(lookupGlossary(g, 'Stormcast Eternals')).toBeUndefined();
  });
});

describe('format helpers', () => {
  it('formats rend as a negative modifier', () => {
    expect(formatRend('1')).toBe('-1');
    expect(formatRend('-')).toBe('-');
    expect(formatRend('0')).toBe('-');
  });

  it('title-cases keywords', () => {
    expect(titleCase('WARRIOR CHAMBER')).toBe('Warrior Chamber');
    expect(titleCase('WARD (5+)')).toBe('Ward (5+)');
  });

  it('formats regiment options', () => {
    expect(formatRegimentOption({ name: 'WARRIOR CHAMBER', kind: 'keyword', slot: 'option' })).toBe(
      'Any Warrior Chamber',
    );
    expect(
      formatRegimentOption({ name: 'Gryph-hounds', kind: 'unit', slot: 'option', max: 1 }),
    ).toBe('0-1 Gryph-hounds');
  });
});
