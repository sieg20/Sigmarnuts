import { describe, expect, it } from 'vitest';
import { coreAbilities } from '../src/core-abilities.ts';
import { CoreAbilities } from '../src/schema.ts';

describe('core abilities (hand-written)', () => {
  const data = coreAbilities();
  const byName = new Map(data.abilities.map((a) => [a.ability.name, a]));

  it('matches the schema and has unique ids', () => {
    expect(() => CoreAbilities.parse(data)).not.toThrow();
    const ids = data.abilities.map((a) => a.ability.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('covers the core abilities, commands and magic', () => {
    expect([...byName.keys()]).toEqual(
      expect.arrayContaining([
        'Normal Move',
        'Run',
        'Retreat',
        'Shoot',
        'Charge',
        'Fight',
        'Rally',
        'Magical Intervention',
        'Redeploy',
        'At the Double',
        'Covering Fire',
        'Counter-charge',
        'Forward to Victory',
        'All-out Attack',
        'All-out Defence',
        'Power Through',
        'Unbind',
        'Banish Manifestation',
        'Sacred Rites',
      ]),
    );
  });

  it('gives every command its cost and every ability a timing', () => {
    for (const { group, ability: a } of data.abilities) {
      expect(a.timing?.phase ?? a.timing?.reaction, a.name).toBeTruthy();
      if (group === 'command') expect(a.cost, a.name).toMatch(/^\d$/);
      else expect(a.cost, a.name).toBeUndefined();
      // Reactions say who uses them; everything else says who declares it.
      expect(a.timing?.reaction ? a.usedBy : (a.declare ?? a.usedBy), a.name).toBeTruthy();
    }
    expect(byName.get('Counter-charge')!.ability.cost).toBe('2');
    expect(byName.get('Rally')!.ability.timing!.player).toBe('any');
    expect(byName.get('Redeploy')!.ability.timing).toMatchObject({
      phase: 'movement',
      player: 'enemy',
    });
  });
});
