/**
 * Play mode: list snapshot, ability index and the game state, on the generated data. Skipped
 * when the data hasn't been built (`npm run data:build`).
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Army, Core, Manifest, RosterIndex } from '@aos/aos-data/schema';
import { Dataset, hydrateFile, type Catalogue, type GameSystem } from '@aos/bsdata';
import {
  addForce,
  addSelection,
  Catalog,
  choices,
  createRoster,
  evaluate,
  type Roster,
} from '@aos/roster';
import type { BuilderArmy, UnitIndex } from '../src/lib/builder/types';
import { buildView } from '../src/lib/builder/view';
import {
  buildPlayIndex,
  canUse,
  coveredBy,
  friendlyNeeds,
  reactionSlots,
  shownIn,
  type PlayIndex,
} from '../src/lib/play/abilities';
import { isUsed, nextStep, replay, roundCp, total } from '../src/lib/play/game';
import { snapshotList } from '../src/lib/play/snapshot';
import type { GameEvent, GameSetup, ListSnapshot, NewEvent } from '../src/lib/play/types';

const gen = resolve(import.meta.dirname, '../../../packages/aos-data/generated');
const hasData = existsSync(join(gen, 'roster/index.json'));
const json = <T>(path: string): T => JSON.parse(readFileSync(join(gen, path), 'utf8')) as T;

describe.skipIf(!hasData)('play mode (generated data)', () => {
  let index: RosterIndex;
  let manifest: Manifest;
  let core: Core;
  let armies: Map<string, Army>;
  let unitIndex: UnitIndex;

  beforeAll(() => {
    index = json('roster/index.json');
    manifest = json('manifest.json');
    core = json('core.json');
    armies = new Map(
      readdirSync(join(gen, 'armies')).map((f) => {
        const a = json<Army>(`armies/${f}`);
        return [a.slug, a];
      }),
    );
    unitIndex = { armies: {}, casters: {} };
    const ordered = [...armies.values()].sort(
      (a, b) => Number(a.kind !== 'faction') - Number(b.kind !== 'faction'),
    );
    for (const a of ordered) for (const u of a.units) unitIndex.armies[u.id] ??= a.slug;
  });

  /** A small Stormcast list: formation, lores, tactics, two regiments with an enhancement. */
  function stormcast(): ListSnapshot {
    const army = manifest.armies.find((a) => a.name === 'Stormcast Eternals')!;
    const read = (n: string) => json(`roster/${n}.json`);
    const cat = new Catalog(
      new Dataset(hydrateFile<GameSystem>(read('gamesystem')), [
        hydrateFile<Catalogue>(read(army.id)),
        hydrateFile<Catalogue>(read(index.regimentsOfRenownId!)),
      ]),
    );
    let r: Roster = createRoster(cat, {
      name: 'Play test',
      catalogueId: army.id,
      forceEntryId: index.battlePacks.at(-1)!.id,
      costLimits: { points: 2000 },
    });
    const pick = (parent: string, name: string, nth = 0) => {
      const x = choices(evaluate(cat, r).ev, parent).filter((y) => y.name === name)[nth];
      if (!x) throw new Error(`no choice ${name}`);
      const res = addSelection(cat, r, parent, x.entryId);
      r = res.roster;
      return res.id;
    };
    const top = r.forces[0]!.id;
    const cards = r.forces[0]!.selections.find(
      (s) => evaluate(cat, r).ev.byId.get(s.id)?.state.name === 'Battle Tactic Cards',
    )!;
    for (const c of choices(evaluate(cat, r).ev, cards.id).slice(0, 2)) pick(cards.id, c.name);
    const formation = pick(top, 'Battle Formation');
    pick(formation, choices(evaluate(cat, r).ev, formation)[0]!.name);
    const lore = pick(top, 'Manifestation Lore');
    pick(lore, choices(evaluate(cat, r).ev, lore)[0]!.name);
    const regiment = buildView(evaluate(cat, r), index).addable.find((f) => f.kind === 'regiment')!;
    const reg = addForce(cat, r, top, regiment.entryId);
    r = reg.roster;
    const kq = pick(reg.id, 'Lord-Celestant');
    pick(kq, 'General');
    pick(kq, 'Staunch Defender');
    pick(reg.id, 'Vindictors');
    pick(reg.id, 'Vindictors');

    const builderArmy: BuilderArmy = army;
    const saved = {
      id: r.id,
      roster: r,
      createdAt: 0,
      updatedAt: 0,
      summary: { armyName: '', battlePack: '', points: 0, limit: 2000, errors: 0 },
    };
    return snapshotList(saved, evaluate(cat, r), index, builderArmy, unitIndex, 'GHB');
  }

  const playIndex = (list: ListSnapshot): PlayIndex => {
    const slugs = [list.armySlug, list.parentSlug, ...list.units.map((u) => u.armySlug)];
    const files = [...new Set(slugs)].flatMap((s) => (s && armies.get(s) ? [armies.get(s)!] : []));
    return buildPlayIndex(list, files, core);
  };

  it('snapshots a list and finds the rules of everything in it', () => {
    const list = stormcast();
    expect(list.units.map((u) => u.name)).toEqual(['Lord-Celestant', 'Vindictors', 'Vindictors']);
    expect(list.units[0]!.general).toBe(true);
    expect(list.units[1]!.models).toBe(5);

    const p = playIndex(list);
    expect(p.missing).toEqual([]);
    expect(p.tactics).toHaveLength(2);
    const titles = p.sections.map((s) => s.title);
    expect(titles.slice(0, 2)).toEqual(['Core rules', 'Battle traits']);
    expect(p.sections.find((s) => s.subtitle === 'Battle Formation')).toBeDefined();
    expect(p.sections.find((s) => s.subtitle === 'Manifestation Lore')).toBeDefined();
    expect(p.sections.filter((s) => s.kind === 'manifestation').length).toBeGreaterThan(0);
    // The heroic trait shows on the Lord-Celestant, with where it came from.
    const kq = p.sections.find((s) => s.title === 'Lord-Celestant')!;
    expect(kq.subtitle).toMatch(/^General · /);
    expect(kq.abilities.some((a) => a.from === 'Heroic Traits: Staunch Defender')).toBe(true);
    // Units and manifestations carry their warscroll (Move, the datasheet) and its page.
    expect(kq.warscroll?.stats.move).toMatch(/^\d+"$/);
    expect(kq.href).toMatch(/^\/army\/stormcast-eternals\/unit\//);
    for (const s of p.sections.filter((s) => s.kind === 'unit' || s.kind === 'manifestation')) {
      expect(s.warscroll).toBeDefined();
      expect(s.href).toBeDefined();
    }
    // Two Vindictors units: separate sections, separate once-per-unit uses.
    const v = p.sections.filter((s) => s.title === 'Vindictors');
    expect(v).toHaveLength(2);
    const [a, b] = v.map((s) => s.abilities.find((x) => x.limit && !x.usageKey.startsWith('army')));
    if (a && b) expect(a.usageKey).not.toBe(b.usageKey);
  });

  it('shows abilities by phase and by whose turn it is', () => {
    const p = playIndex(stormcast());
    const core = (name: string) => p.sections[0]!.abilities.find((a) => a.ability.name === name)!;
    expect(shownIn(core('Shoot'), 'shooting', true)).toBe(true);
    expect(shownIn(core('Shoot'), 'shooting', false)).toBe(false);
    expect(shownIn(core('Covering Fire'), 'shooting', false)).toBe(true);
    expect(shownIn(core('Fight'), 'combat', false)).toBe(true);
    expect(shownIn(core('Fight'), 'combat', true)).toBe(true);
    // Reactions show where their trigger happens.
    expect(shownIn(core('Unbind'), 'hero', false)).toBe(true);
    expect(shownIn(core('Unbind'), 'hero', true)).toBe(false);
    expect(shownIn(core('All-out Defence'), 'combat', true)).toBe(true);
    expect(core('Counter-charge').cost).toBe(2);
    expect(core('Counter-charge').limit).toBe('oncePerPhase');
  });

  it('reads reaction triggers', () => {
    expect(reactionSlots('You declared a **^^Fight^^** ability for this unit')).toEqual([
      { phase: 'combat', player: 'any' },
    ]);
    expect(reactionSlots('Opponent declared a Charge ability for an enemy unit')).toEqual([
      { phase: 'charge', player: 'enemy' },
    ]);
    expect(reactionSlots("You declared the 'Redeploy' command for this unit")).toEqual([
      { phase: 'movement', player: 'enemy' },
    ]);
    expect(reactionSlots('This unit was picked as the target of a non-Core ability')).toEqual([]);
  });

  it('reads which friendly keywords an ability needs', () => {
    expect(friendlyNeeds('Pick a friendly **^^Wizard^^** or **^^Priest^^**.')).toEqual([
      ['Wizard'],
      ['Priest'],
    ]);
    expect(friendlyNeeds('Pick a friendly **^^Hero^^** **^^Infantry^^** unit.')).toEqual([
      ['Hero', 'Infantry'],
    ]);
    expect(
      friendlyNeeds('Pick a friendly **^^Skyvessel^^**, **^^Skyfarer^^** or **^^Arkanaut^^** unit'),
    ).toEqual([['Skyvessel'], ['Skyfarer'], ['Arkanaut']]);
    expect(friendlyNeeds('Pick a friendly non-**^^Hero^^** unit.')).toBeNull();
    expect(friendlyNeeds('Pick a friendly unit that is not in combat.')).toBeNull();
    const kw = new Set(['OSSIARCH BONEREAPERS', 'WIZARD', 'HERO', 'SKYVESSEL']);
    expect(coveredBy('Ossiarch Bonereapers Wizard', kw)).toBe(true);
    expect(coveredBy('Skyvessels', kw)).toBe(true);
    expect(coveredBy('Ossiarch Bonereapers Priest', kw)).toBe(false);
  });

  it('hides abilities no unit in the list can use', () => {
    const p = playIndex(stormcast());
    const core = (name: string) => p.sections[0]!.abilities.find((a) => a.ability.name === name)!;
    const all = () => true;
    // A Lord-Celestant and Vindictors: no Wizard, no Priest.
    expect(canUse(p, core('Rally'), all)).toBe(true);
    expect(canUse(p, core('Unbind'), all)).toBe(false);
    expect(canUse(p, core('Banish Manifestation'), all)).toBe(false);
    expect(canUse(p, core('Magical Intervention'), all)).toBe(false);
    expect(canUse(p, core('Sacred Rites'), all)).toBe(false);
  });

  it('puts every ability of every army somewhere: a phase, Reactions or Passives', () => {
    const lost: string[] = [];
    const hidden: string[] = [];
    for (const a of armies.values()) {
      const list: ListSnapshot = {
        listId: 'x',
        name: 'x',
        armyId: a.id,
        armySlug: a.slug,
        parentSlug: a.parent,
        armyName: a.name,
        battlePackId: '',
        battlePackName: '',
        points: 0,
        picks: [...a.formations, ...a.spellLores, ...a.prayerLores, ...a.manifestationLores].map(
          (o) => [o.id],
        ),
        renown: [],
        units: a.units.map((u) => ({
          id: u.id,
          entryId: u.id,
          name: u.name,
          armySlug: a.slug,
          models: 1,
          general: false,
          force: '',
          picks: a.enhancements.flatMap((t) =>
            t.groups.flatMap((g) => g.options.map((o) => [o.id])),
          ),
        })),
      };
      const p = playIndex(list);
      expect(p.missing).toEqual([]);
      for (const s of p.sections)
        for (const x of s.abilities) {
          if (!x.slots.length && !x.reaction && !x.passive)
            lost.push(`${a.name} / ${s.title}: ${x.ability.name} (${x.ability.timing?.raw})`);
          // With every unit of the army in the list, almost nothing should need someone missing.
          if (!canUse(p, x, () => true))
            hidden.push(`${a.name} / ${s.title}: ${x.ability.name}: ${JSON.stringify(x.needs)}`);
        }
    }
    // Core rules hide in armies with no Wizard or Priest; anything else is faction terrain or a
    // manifestation-only ability in an Army of Renown that can't take what it needs.
    expect(hidden.filter((h) => !h.includes('/ Core rules:')).length).toBeLessThan(8);
    // Timings with no phase ("Once Per Turn (Army)" alone) are shown under "Any time".
    const distinct = new Set(lost.map((l) => l.replace(/^[^/]*\/ /, '')));
    expect([...distinct].length).toBeLessThan(5);
  });

  describe('game state', () => {
    const setup = { list: {} as ListSnapshot, opponentName: '', extraCp: false } as GameSetup;
    const play = (events: NewEvent[]) =>
      replay(
        setup,
        events.map((e, i) => ({ ...e, at: i }) as GameEvent),
      );
    const next = (n: number): NewEvent[] => Array.from({ length: n }, () => ({ t: 'next' }));

    it('steps through rounds, turns and phases', () => {
      let s = play([]);
      expect(s.phase).toBe('deployment');
      expect(nextStep(s)).toBe('round');
      s = play([{ t: 'round', first: 'opponent', underdog: null }]);
      expect(s).toMatchObject({ round: 1, turn: 0, phase: 'startOfBattleRound', active: null });
      expect(s.cp).toBe(4);
      s = play([{ t: 'round', first: 'opponent', underdog: null }, ...next(2)]);
      expect(s).toMatchObject({ turn: 1, phase: 'hero', active: 'opponent' });
      s = play([{ t: 'round', first: 'opponent', underdog: null }, ...next(8)]);
      expect(s).toMatchObject({ turn: 2, phase: 'startOfTurn', active: 'me' });
      s = play([{ t: 'round', first: 'opponent', underdog: null }, ...next(14)]);
      expect(s).toMatchObject({ turn: 2, phase: 'endOfTurn' });
      expect(nextStep(s)).toBe('round');
      // "Next" past the end of a round does nothing: a new round needs who goes first.
      expect(play([{ t: 'round', first: 'opponent', underdog: null }, ...next(20)]).phase).toBe(
        'endOfTurn',
      );
    });

    it('gives command points per round, spends them and loses the rest', () => {
      expect(roundCp({ ...setup, extraCp: true }, 'me')).toBe(6);
      const s = play([
        { t: 'round', first: 'me', underdog: 'me' },
        ...next(2),
        { t: 'use', key: 'army:cmd', cost: 2 },
        { t: 'cp', delta: -1 },
      ]);
      expect(s.cp).toBe(2);
      const r2 = play([
        { t: 'round', first: 'me', underdog: 'me' },
        { t: 'use', key: 'army:cmd', cost: 2 },
        ...next(14),
        { t: 'round', first: 'me', underdog: null },
      ]);
      expect(r2.cp).toBe(4);
    });

    it('resets once-per limits on their own', () => {
      const base: NewEvent[] = [{ t: 'round', first: 'me', underdog: null }, ...next(2)];
      const used = [...base, { t: 'use', key: 'k' } as NewEvent];
      expect(isUsed(play(used), 'k', 'oncePerPhase')).toBe(true);
      expect(isUsed(play([...used, ...next(1)]), 'k', 'oncePerPhase')).toBe(false);
      expect(isUsed(play([...used, ...next(1)]), 'k', 'oncePerTurn')).toBe(true);
      expect(isUsed(play([...used, ...next(6)]), 'k', 'oncePerTurn')).toBe(false);
      expect(isUsed(play([...used, ...next(6)]), 'k', 'oncePerBattleRound')).toBe(true);
      const later = [...used, ...next(12), { t: 'round', first: 'me', underdog: null } as NewEvent];
      expect(isUsed(play(later), 'k', 'oncePerBattleRound')).toBe(false);
      expect(isUsed(play(later), 'k', 'oncePerBattle')).toBe(true);
      expect(isUsed(play(later), 'k', undefined)).toBe(false);
    });

    it('scores victory points per round and ends after round 5', () => {
      const events: NewEvent[] = [];
      for (let r = 1; r <= 5; r++) {
        events.push({ t: 'round', first: 'me', underdog: null }, ...next(14));
        events.push({ t: 'vp', side: 'me', delta: 3 }, { t: 'vp', side: 'opponent', delta: r });
      }
      const s = play(events);
      expect(s.vp.me).toEqual([3, 3, 3, 3, 3]);
      expect(total(s, 'opponent')).toBe(15);
      expect(nextStep(s)).toBe('end');
      expect(play([...events, { t: 'end' }]).over).toBe(true);
    });
  });
});
