import { describe, expect, it } from 'vitest';
import { cleanName, parseRichText, plainText, slugify, splitUnitName } from '../src/text.ts';
import { parseTiming } from '../src/timing.ts';

describe('text helpers', () => {
  it('slugifies names', () => {
    expect(slugify("Gloomspite Gitz - Da King's Gitz")).toBe('gloomspite-gitz-da-kings-gitz');
    expect(slugify('Lord-Celestant on Dracoth')).toBe('lord-celestant-on-dracoth');
  });

  it('cleans catalogue names', () => {
    expect(cleanName('✦ Path to Glory - Ascension')).toBe('Path to Glory - Ascension');
    expect(cleanName('Beasts of Chaos [LEGENDS]')).toBe('Beasts of Chaos');
  });

  it('splits unit names for display', () => {
    expect(splitUnitName('Celestant-Prime, Hammer of Sigmar')).toEqual({
      title: 'Celestant-Prime',
      subtitle: 'Hammer of Sigmar',
    });
    expect(splitUnitName('Lord-Celestant on Dracoth')).toEqual({
      title: 'Lord-Celestant',
      subtitle: 'on Dracoth',
    });
    expect(splitUnitName('Iridan the Witness (Scourge of Aqshy)')).toEqual({
      title: 'Iridan the Witness',
      subtitle: 'Scourge of Aqshy',
    });
    expect(splitUnitName('Liberators')).toEqual({ title: 'Liberators' });
  });

  it('tokenises rich text', () => {
    const s = 'friendly **^^Stormcast Eternals^^** units have **Ward**';
    expect(parseRichText(s)).toEqual([
      { type: 'text', text: 'friendly ' },
      { type: 'keyword', text: 'Stormcast Eternals' },
      { type: 'text', text: ' units have ' },
      { type: 'bold', text: 'Ward' },
    ]);
    expect(plainText(s)).toBe('friendly Stormcast Eternals units have Ward');
  });

  it('tokenises keywords nested inside bold text', () => {
    expect(parseRichText("a **^^Volt-Klaw's Enginecoven^^ Rattling Warpblaster**.")).toEqual([
      { type: 'text', text: 'a ' },
      { type: 'keyword', text: "Volt-Klaw's Enginecoven" },
      { type: 'bold', text: ' Rattling Warpblaster' },
      { type: 'text', text: '.' },
    ]);
  });
});

describe('parseTiming', () => {
  it.each([
    ['Your Hero Phase', { phase: 'hero', player: 'you', army: false }],
    [
      'Once Per Turn (Army), Any Combat Phase',
      { phase: 'combat', player: 'any', frequency: 'oncePerTurn', army: true },
    ],
    ['End of Any Turn', { phase: 'endOfTurn', player: 'any' }],
    ['Deployment Phase', { phase: 'deployment' }],
    [
      'Once Per Battle Round (Army), Start of Battle Round',
      { phase: 'startOfBattleRound', frequency: 'oncePerBattleRound', army: true },
    ],
    ['Start of First Battle Round', { phase: 'startOfBattleRound' }],
    ['Enemy Movement Phase', { phase: 'movement', player: 'enemy' }],
    ['Your Movement  Phase', { phase: 'movement', player: 'you' }],
    ['Once Per Phase (Army), Your CombatPhase', { phase: 'combat', player: 'you' }],
    ['Once Per Battle, Start of Battle', { phase: 'startOfBattleRound' }],
    ['End of the First Battle Round', { phase: 'endOfTurn' }],
  ])('%s', (raw, expected) => {
    expect(parseTiming(raw)).toMatchObject({ raw, ...expected });
  });

  it('parses reactions', () => {
    const t = parseTiming('Once Per Battle, Reaction: You declared a **^^Fight^^** ability');
    expect(t.frequency).toBe('oncePerBattle');
    expect(t.reaction).toBe('You declared a **^^Fight^^** ability');
    expect(t.phase).toBeUndefined();
  });

  it('treats a missing "Reaction:" prefix as a reaction', () => {
    expect(
      parseTiming('You declared a **^^Fight^^** ability for this unit').reaction,
    ).toBeDefined();
    expect(parseTiming('Opponent declared a **^^Shoot^^** ability').reaction).toBeDefined();
  });
});
