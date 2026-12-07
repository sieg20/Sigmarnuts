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
  buildOpponentIndex,
  buildPlayIndex,
  canUse,
  coveredBy,
  friendlyNeeds,
  knownTail,
  rageUseOf,
  reactionSlots,
  shownIn,
  type PlayIndex,
} from '../src/lib/play/abilities';
import { isUsed, nextStep, replay, roundCp, tacticKey, total } from '../src/lib/play/game';
import type { Ability } from '@aos/aos-data/schema';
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

  it("reads the opponent's list without core rules, with their own unit ids", () => {
    const list = stormcast();
    const slugs = [list.armySlug, ...list.units.map((u) => u.armySlug)];
    const files = [...new Set(slugs)].flatMap((s) => (s && armies.get(s) ? [armies.get(s)!] : []));
    const mine = buildPlayIndex(list, files, core);
    const theirs = buildOpponentIndex(list, files, core);
    expect(theirs.sections.some((s) => s.kind === 'core' || s.id === 'season')).toBe(false);
    expect(theirs.sections.some((s) => s.id === 'traits')).toBe(true);
    // Same list on both sides: their units never share an id with yours.
    const theirUnits = theirs.sections.flatMap((s) => (s.unitId ? [s.unitId] : []));
    expect(theirUnits.length).toBe(mine.sections.filter((s) => s.unitId).length);
    expect(theirUnits.every((id) => id.startsWith('opp:'))).toBe(true);
    expect([...theirs.keywords.keys()].every((id) => id.startsWith('opp:'))).toBe(true);
    // Only abilities of the sections kept.
    const kept = new Set(theirs.sections.map((s) => s.id));
    expect([...theirs.abilities.values()].every((a) => kept.has(a.sectionId))).toBe(true);
    // Their abilities can still be checked against their own units' keywords.
    const a = theirs.sections.flatMap((s) => s.abilities).find((x) => x.needs);
    if (a) expect(canUse(theirs, a, () => true)).toBe(true);
  });

  it('snapshots a list and finds the rules of everything in it', () => {
    const list = stormcast();
    expect(list.units.map((u) => u.name)).toEqual(['Lord-Celestant', 'Vindictors', 'Vindictors']);
    expect(list.units[0]!.general).toBe(true);
    expect(list.units[1]!.models).toBe(5);

    const p = playIndex(list);
    expect(p.missing).toEqual([]);
    expect(p.tactics).toHaveLength(2);
    const titles = p.sections.map((s) => s.title);
    expect(titles.slice(0, 3)).toEqual(['Core rules', 'Fury and rage dice', 'Battle traits']);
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

  /** A list of these units of an army, with these army-wide picks. */
  const listOf = (a: Army, units: Army['units'], picks: string[][], unitPicks: string[][] = []) =>
    ({
      listId: 'x',
      name: 'x',
      armyId: a.id,
      armySlug: a.slug,
      parentSlug: a.parent,
      armyName: a.name,
      battlePackId: '',
      battlePackName: '',
      points: 0,
      picks,
      renown: [],
      units: units.map((u, i) => ({
        id: `u${i}`,
        entryId: u.id,
        name: u.name,
        armySlug: a.slug,
        models: 1,
        general: false,
        force: '',
        picks: i === 0 ? unitPicks : [],
      })),
    }) satisfies ListSnapshot;

  it("hides every army's prayer lores when the list has no Priest", () => {
    const shown: string[] = [];
    for (const a of armies.values()) {
      if (!a.prayerLores.length) continue;
      const units = a.units.filter(
        (u) => !/^Anvil of Apotheosis/.test(u.name) && !u.keywords.some((k) => /priest/i.test(k)),
      );
      const p = playIndex(
        listOf(
          a,
          units,
          a.prayerLores.map((o) => [o.id]),
        ),
      );
      for (const s of p.sections)
        if (s.id.startsWith('option:'))
          for (const x of s.abilities)
            if (canUse(p, x, () => true)) shown.push(`${a.name}: ${x.ability.name}`);
    }
    expect(shown).toEqual([]);
  });

  it('gives a keyword from an enhancement to its bearer only', () => {
    const a = armies.get('sons-of-behemat')!;
    const lantern = a.enhancements
      .flatMap((t) => t.groups.flatMap((g) => g.options))
      .find((o) => o.name === 'Glowy Lantern')!;
    const gargants = a.units.filter((u) => /^(Warstomper|Gatebreaker) Mega-Gargant$/.test(u.name));
    expect(gargants).toHaveLength(2);
    const list = listOf(
      a,
      gargants,
      a.prayerLores.map((o) => [o.id]),
      [[lantern.id]],
    );
    const p = playIndex(list);
    const prayer = p.sections.find((s) => s.id.startsWith('option:'))!.abilities[0]!;
    expect(canUse(p, prayer, () => true)).toBe(true);
    // The bearer destroyed: no one else can chant.
    expect(canUse(p, prayer, (id) => id !== 'u0')).toBe(false);
    expect(knownTail('Drothkeepers Priest', new Set(['PRIEST']))).toBe('Priest');
    expect(knownTail('Drothkeepers', new Set(['PRIEST']))).toBeNull();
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

  it('adds the fury rules in the 2026-27 battle pack and reads rage dice costs', () => {
    const list = stormcast();
    const p = playIndex(list);
    expect(p.fury).toBe(true);
    const season = p.sections.find((s) => s.id === 'season')!;
    expect(season.abilities.map((a) => a.ability.name)).toEqual([
      'Raising the Heat',
      'Simmering Rage',
      'Eruption of Fury',
      'Activate Place of Power',
      'Fight Through the Pain',
    ]);
    const [heat, simmer, eruption, place, pain] = season.abilities;
    expect(place).toMatchObject({ special: 'place', limit: 'oncePerTurn' });
    expect(place!.slots).toEqual([{ phase: 'startOfTurn', player: 'any' }]);
    expect(place!.needs).toEqual([['Hero']]);
    expect(heat!.special).toBe('heat');
    expect(simmer!.special).toBe('simmer');
    expect(eruption!.slots).toEqual([{ phase: 'endOfTurn', player: 'any' }]);
    expect(eruption!.rage).toEqual({ min: 1, max: 3, bump: false });
    expect(pain).toMatchObject({ special: 'pain', passive: true });
    // Core rules don't repeat them, and an older battle pack has none of it.
    expect(p.sections.find((s) => s.id === 'core')!.abilities.some((a) => a.special)).toBe(false);
    const old = playIndex({ ...list, battlePackId: index.battlePacks[0]!.id });
    expect(old.fury).toBe(false);
    expect(old.sections.some((s) => s.id === 'season')).toBe(false);

    const ab = (effect: string) => ({ effect }) as Ability;
    const lower = "If your opponent's **fury level** is lower than yours, they must increase";
    expect(rageUseOf(ab(`Spend 1 **rage dice**. ${lower}`))).toEqual({
      min: 1,
      max: 1,
      bump: true,
    });
    expect(rageUseOf(ab('You can spend 1 **rage dice**. If you do:'))).toMatchObject({
      min: 0,
      max: 1,
    });
    expect(rageUseOf(ab('Then, you can spend up to 3 rage dice. If you do:'))).toMatchObject({
      min: 0,
      max: 3,
    });
    expect(rageUseOf(ab('Spend any number of rage dice.'))?.max).toBe(Infinity);
    expect(rageUseOf(ab('Spend 1 **rage dice** for each target.'))).toMatchObject({
      min: 1,
      max: Infinity,
    });
    expect(
      rageUseOf(ab('If this unit used a Fight ability this turn, spend 1 rage dice.'))?.min,
    ).toBe(1);
    // Not costs: someone else's rage dice, or a condition on another ability.
    expect(rageUseOf(ab('Your opponent cannot spend rage dice as part of it.'))).toBeUndefined();
    expect(
      rageUseOf(ab("If you spend rage dice as part of the 'Fight Through the Pain' ability")),
    ).toBeUndefined();
    expect(rageUseOf(ab('Each time your opponent spends any rage dice'))).toBeUndefined();
    expect(
      rageUseOf(ab("Each time it uses 'Eruption of Fury', if you spend 1 rage dice as part of it")),
    ).toBeUndefined();
  });

  it('finds a rage dice cost on faction abilities in every army that has them', () => {
    let costs = 0;
    for (const a of armies.values())
      for (const x of [...a.units.flatMap((u) => u.abilities), ...a.battleTraits])
        if (/^\s*(you can |then, you can )?spend \S+ \*{0,2}rage dice/i.test(x.effect ?? ''))
          if (rageUseOf(x)) costs++;
          else throw new Error(`no cost read from ${a.name}: ${x.name}`);
    expect(costs).toBeGreaterThan(20);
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

    it('tracks fury levels and rage dice', () => {
      const heat: NewEvent = { t: 'use', key: 'army:heat', setFury: { me: 2, opponent: 1 } };
      let s = play([heat]);
      expect(s.fury).toEqual({ me: 2, opponent: 1 });
      expect(s.rage).toBe(0);
      // Simmering Rage: rage dice equal to your fury level each round; unspent ones are lost.
      s = play([heat, { t: 'round', first: 'me', underdog: null }]);
      expect(s.rage).toBe(2);
      s = play([
        heat,
        { t: 'round', first: 'me', underdog: null },
        { t: 'use', key: 'army:x', rage: 1, fury: { opponent: 1 } },
        { t: 'fury', side: 'me', delta: 9 },
        { t: 'rage', delta: 1 },
      ]);
      expect(s.rage).toBe(2);
      expect(s.fury).toEqual({ me: 7, opponent: 2 });
      // Fight Through the Pain lowers your fury level, not below 0.
      s = play([heat, { t: 'use', key: 'pain', rage: 3, fury: { me: -3 } }]);
      expect(s.fury.me).toBe(0);
      expect(s.rage).toBe(0);
      s = play([
        heat,
        { t: 'fury', side: 'me', delta: 3 },
        ...[1, 2].flatMap(() => [
          { t: 'round', first: 'me', underdog: null } as NewEvent,
          ...next(14),
        ]),
      ]);
      expect(s.rage).toBe(5);
      // Ignite Fury: 2 rage dice and 2 fury levels (up to 7).
      s = play([heat, { t: 'use', key: 'place', gain: 2, fury: { me: 2 } }]);
      expect(s.rage).toBe(2);
      expect(s.fury.me).toBe(4);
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

    it("keeps each side's battle tactics apart", () => {
      const s = play([
        { t: 'round', first: 'me', underdog: null },
        { t: 'tactic', card: 'c', tier: 'Affray' },
        { t: 'tactic', card: 'c', tier: 'Affray', side: 'opponent' },
        { t: 'tactic', card: 'c', tier: 'Strike', side: 'opponent' },
        { t: 'tactic', card: 'c', tier: 'Strike', side: 'opponent' },
      ]);
      expect(s.tactics.has(tacticKey('me', 'c', 'Affray'))).toBe(true);
      expect(s.tactics.has(tacticKey('opponent', 'c', 'Affray'))).toBe(true);
      expect(s.tactics.has(tacticKey('opponent', 'c', 'Strike'))).toBe(false);
      expect(s.tactics.size).toBe(2);
    });
  });
});
