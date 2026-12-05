/**
 * Roster engine against the real upstream data (pinned in data-source.json).
 * Skipped when the data has not been fetched (`npm run data:fetch`).
 *
 * Rules checked against the AoS 4 General's Handbook 2025-26 and New Recruit on 2026-11-30.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  bundleCatalogue,
  compactFile,
  Dataset,
  hydrateFile,
  stripForEngine,
  type BsFile,
  type Catalogue,
  type GameSystem,
} from '@aos/bsdata';
import { loadDataset } from '@aos/bsdata/node';
import {
  addForce,
  addSelection,
  Catalog,
  choices,
  createRoster,
  evaluate,
  forceChoices,
  moveSelection,
  moveTargets,
  normalize,
  remove,
  swapSelection,
  type Roster,
} from '../src/index.ts';

const repoRoot = resolve(import.meta.dirname, '../../..');
const source = JSON.parse(readFileSync(join(repoRoot, 'data-source.json'), 'utf8'));
const dataDir = join(repoRoot, source.dir);
const hasData = existsSync(dataDir);

const GHB_2025 = 'f079-501a-2738-6845';
const REGIMENT = '376a-6b97-8699-dd59';
const AUXILIARY = '8732-47c4-9f1c-e71e';

describe.skipIf(!hasData)('roster engine (real data)', () => {
  let cat: Catalog;
  beforeAll(() => {
    cat = new Catalog(loadDataset(dataDir));
  });

  /** A small builder that picks entries by name, like a user would. */
  function builder(catalogueName: string, pointsLimit = 2000) {
    const c = cat.ds.catalogue(catalogueName);
    if (!c) throw new Error(`no catalogue ${catalogueName}`);
    let r: Roster = createRoster(cat, {
      name: 'Test',
      catalogueId: c.id,
      forceEntryId: GHB_2025,
      costLimits: { points: pointsLimit },
    });
    const b = {
      catalogueId: c.id,
      get roster() {
        return r;
      },
      set roster(v: Roster) {
        r = v;
      },
      top: () => r.forces[0]!.id,
      options: (containerId: string) => choices(evaluate(cat, r).ev, containerId),
      pick(containerId: string, name: string) {
        const ch = b.options(containerId).find((x) => x.name === name);
        if (!ch) {
          const have = b.options(containerId).map((x) => x.name);
          throw new Error(`"${name}" is not a choice here. Choices: ${have.join(', ')}`);
        }
        const res = addSelection(cat, r, containerId, ch.entryId);
        r = res.roster;
        return res.id;
      },
      /** Add a root entry by name even if it isn't offered (to test errors). */
      force(containerId: string, name: string) {
        const d = cat.roots(c.id).find((x) => x.entry.name === name);
        if (!d) throw new Error(`no root entry ${name}`);
        const res = addSelection(cat, r, containerId, d.id);
        r = res.roster;
        return res.id;
      },
      regiment(entry = REGIMENT) {
        const res = addForce(cat, r, r.forces[0]!.id, entry);
        r = res.roster;
        return res.id;
      },
      result: () => evaluate(cat, r),
      errors: () => evaluate(cat, r).errors.map((e) => e.text),
      points: () => evaluate(cat, r).total('points'),
      /** Pick the two battle tactic cards and a battle formation. */
      setup() {
        const tactics = r.forces[0]!.selections.find(
          (s) => evaluate(cat, r).ev.byId.get(s.id)?.state.name === 'Battle Tactic Cards',
        )!;
        const cards = b.options(tactics.id).slice(0, 2);
        for (const card of cards) b.pick(tactics.id, card.name);
        const formation = b.pick(b.top(), 'Battle Formation');
        const f = b.options(formation)[0];
        if (f) b.pick(formation, f.name);
      },
    };
    return b;
  }

  it('starts a roster with mandatory entries and tells you what is missing', () => {
    const b = builder('Stormcast Eternals');
    const names = b.result().ev.order.map((n) => n.state.name);
    expect(names).toContain('Battle Tactic Cards');
    expect(b.errors()).toContain('Your army needs at least 1 Regiment (it has 0).');
    expect(b.errors()).toContain('Battle Tactic Cards: choose 2 Battle Tactic Cards (0 chosen).');
  });

  it('builds a legal Stormcast list with no errors', () => {
    const b = builder('Stormcast Eternals');
    b.setup();
    const r1 = b.regiment();
    const kq = b.pick(r1, 'Knight-Questor');
    b.pick(kq, 'General');
    b.pick(kq, 'Staunch Defender');
    b.pick(r1, 'Reclusians');
    b.pick(r1, 'Gryph-hounds');
    b.pick(r1, 'Prosecutors');
    const r2 = b.regiment();
    const lc = b.pick(r2, 'Lord-Celestant');
    b.pick(lc, 'Mirrorshield');
    b.pick(r2, 'Vindictors');
    b.pick(r2, 'Liberators');
    expect(b.errors()).toEqual([]);
    // Knight-Questor 100 + Reclusians 140 + Gryph-hounds 80 + Lord-Celestant, units...
    const ev = b.result().ev;
    const pts = (name: string) =>
      ev.order
        .find((n) => n.kind === 'selection' && n.state.name === name)!
        .state.costs.get('points');
    expect(pts('Knight-Questor')).toBe(100);
    expect(pts('Reclusians')).toBe(140);
    expect(b.points()).toBeLessThanOrEqual(2000);
  });

  it('fills in models and weapons, and doubles them (and the cost) when reinforced', () => {
    const b = builder('Stormcast Eternals');
    const r1 = b.regiment();
    b.pick(r1, 'Lord-Celestant');
    const v = b.pick(r1, 'Vindictors');
    const unit = () => b.result().ev.byId.get(v)!;
    const models = () => unit().selections.find((s) => s.state.name === 'Vindictor')!;
    expect(models().data.number).toBe(5);
    expect(models().selections[0]!.data.number).toBe(5); // Stormspear per model
    expect(unit().state.costs.get('points')).toBe(90);
    expect(b.options(v).map((c) => c.name)).not.toContain('Vindictor'); // fixed, not a choice
    const reinforced = b.pick(v, 'Reinforced');
    expect(models().data.number).toBe(10);
    expect(models().selections[0]!.data.number).toBe(10);
    expect(unit().state.costs.get('points')).toBe(180);
    b.roster = remove(cat, b.roster, reinforced);
    expect(models().data.number).toBe(5);
  });

  it("limits a regiment to its leader's options", () => {
    const b = builder('Stormcast Eternals');
    const r1 = b.regiment();
    // Before a leader is chosen, only heroes can be added.
    expect(b.options(r1).map((c) => c.name)).not.toContain('Vindictors');
    b.pick(r1, 'Knight-Questor');
    const opts = b.options(r1).map((c) => c.name);
    expect(opts).toEqual(
      expect.arrayContaining(['Gryph-hounds', 'Questor Soulsworn', 'Prosecutors', 'Reclusians']),
    );
    expect(opts).not.toContain('Vindictors');
    b.force(r1, 'Vindictors');
    expect(b.errors()).toContain("Vindictors can't be taken here.");
  });

  it('caps regiment size: 3 units, or 4 in the general’s regiment', () => {
    const b = builder('Stormcast Eternals');
    const r1 = b.regiment();
    const lc = b.pick(r1, 'Lord-Celestant');
    const vindictors = () => b.options(r1).find((c) => c.name === 'Vindictors')!;
    for (let i = 0; i < 3; i++) b.pick(r1, 'Vindictors');
    expect(vindictors().blocked).toBe('Regiment is full (4 units)');
    b.pick(r1, 'Vindictors');
    expect(b.errors()).toContain('Regiment can include at most 4 units (it has 5).');
    b.pick(lc, 'General');
    expect(b.errors().filter((e) => e.startsWith('Regiment can include'))).toEqual([]);
    expect(vindictors().blocked).toBe('Regiment is full (5 units)');
  });

  it('needs exactly one general', () => {
    const b = builder('Stormcast Eternals');
    const r1 = b.regiment();
    const a = b.pick(r1, 'Lord-Celestant');
    expect(b.errors()).toContain('Your army needs a General.');
    b.pick(a, 'General');
    const r2 = b.regiment();
    const c = b.pick(r2, 'Lord-Vigilant on Gryph-stalker');
    b.pick(c, 'General');
    expect(b.errors()).toContain('General: at most 1 per army (you have 2).');
  });

  it('allows each enhancement type once per army', () => {
    const b = builder('Stormcast Eternals');
    const r1 = b.regiment();
    const a = b.pick(r1, 'Lord-Celestant');
    const r2 = b.regiment();
    const c = b.pick(r2, 'Knight-Questor');
    b.pick(a, 'Mirrorshield');
    const blocked = b.options(c).find((x) => x.name === 'Null Pendant');
    expect(blocked?.blocked).toBe('Limit of 1 per army reached');
    b.roster = addSelection(cat, b.roster, c, blocked!.entryId).roster;
    expect(b.errors()).toContain('Artefacts of Power: at most 1 per army (you have 2).');
  });

  it('checks the points limit and faction terrain', () => {
    const b = builder('Stormcast Eternals', 200);
    const r1 = b.regiment();
    b.pick(r1, 'Lord-Celestant on Stardrake');
    b.pick(b.top(), 'Stormreach Portal');
    b.force(b.top(), 'Stormreach Portal');
    const errors = b.errors();
    expect(errors.some((e) => /^Your army is \d+ pts, over the 200 pts limit\.$/.test(e))).toBe(
      true,
    );
    expect(errors).toContain('Faction Terrain: at most 1 per army (you have 2).');
  });

  it('offers Regiments of Renown by grand alliance and fills in their units', () => {
    const ror = cat.ds.catalogues.find((c) => /Regiments of Renown/.test(c.name))!;
    const visible = (catalogueName: string) => {
      const b = builder(catalogueName);
      const ev = b.result().ev;
      const top = ev.byId.get(b.top()) as Parameters<typeof ev.candidateForce>[2];
      return cat
        .childForces(cat.forceEntry(GHB_2025)!)
        .filter((f) => !ev.candidateForce(f.entry, f.link, top, ror.id).state.hidden)
        .map((f) => f.entry.name);
    };
    expect(visible('Stormcast Eternals')).toContain('Bloodthirsty Shiver');
    expect(visible('Ironjawz')).not.toContain('Bloodthirsty Shiver');

    const b = builder('Stormcast Eternals');
    const shiver = cat
      .childForces(cat.forceEntry(GHB_2025)!)
      .find((f) => f.entry.name === 'Bloodthirsty Shiver')!;
    const res = addForce(cat, b.roster, b.top(), shiver.entry.id, ror.id);
    b.roster = res.roster;
    const force = b.result().ev.byId.get(res.id)!;
    expect(force.selections.filter((s) => s.state.name === 'Akhelian Allopex')).toHaveLength(2);
    // Each unit got a starting loadout, so nothing is missing.
    expect(b.errors().filter((e) => e.includes('Allopex'))).toEqual([]);
  });

  it('applies Army of Renown rules (Big Waaagh!)', () => {
    const b = builder('Ironjawz - Big Waaagh!');
    const r1 = b.regiment();
    const heroes = b.options(r1).map((c) => c.name);
    expect(heroes).toEqual(expect.arrayContaining(['Megaboss', 'Killaboss with Stab-grot']));
    b.pick(r1, 'Megaboss');
    const unequal = () =>
      b.errors().some((e) => e.startsWith('Big Waaagh! rosters must have equal numbers'));
    expect(unequal()).toBe(true);
    // -1 per Ironjawz-led regiment, +1 per Kruleboyz-led one: equal numbers clear the error.
    b.pick(b.regiment(), 'Killaboss with Stab-grot');
    expect(unequal()).toBe(false);
    b.pick(b.regiment(), 'Ardboy Big Boss');
    expect(unequal()).toBe(true);
    // Every hero must count itself: on the Swampcalla the error comes before the modifier that
    // makes it a Regimental Leader.
    b.pick(b.regiment(), 'Swampcalla Shaman with Pot-grot');
    expect(unequal()).toBe(false);
    b.pick(b.regiment(), 'Hobgrot Slittaboss');
    expect(unequal()).toBe(true);
  });

  it('applies limits written on a category (a Legion Subcommander only under Katakros)', () => {
    const b = builder('Ossiarch Bonereapers');
    const allowed = b.regiment();
    b.pick(allowed, 'Katakros, Mortarch of the Necropolis');
    b.pick(allowed, 'Liege-Mortek');
    expect(b.errors().filter((e) => e.includes('Legion Subcommander'))).toEqual([]);

    const other = b.regiment();
    b.pick(other, 'Mortisan Boneshaper');
    const liege = b.options(other).find((c) => c.name === 'Liege-Mortek')!;
    expect(liege.blocked).toBe('Not allowed with this leader');
    b.roster = addSelection(cat, b.roster, other, liege.entryId).roster;
    expect(b.errors()).toContain("Legion Subcommander: this regiment's leader doesn't allow one.");
  });

  it('offers heroes whose entry gains its category after a "hidden unless" check', () => {
    // Both were hidden: the entry's "hidden unless ..." modifier was evaluated before the
    // modifier group that adds the category it checks (plain modifiers ran before groups).
    const kb = builder('Kruleboyz');
    const r1 = kb.regiment();
    kb.pick(r1, 'Killaboss on Corpse-rippa Vulcha');
    expect(kb.options(r1).map((c) => c.name)).toContain('Murknob with Belcha-banna');
    const gm = builder("Gloomspite Gitz - Droggz's Gitmob");
    expect(gm.options(gm.regiment()).map((c) => c.name)).toContain('Snarlboss');
  });

  it('lists the forces that can be added, with their catalogue', () => {
    const b = builder('Stormcast Eternals');
    const ror = cat.ds.catalogues.find((c) => /Regiments of Renown/.test(c.name))!;
    const rorForces = new Set(
      cat
        .childForces(cat.forceEntry(GHB_2025)!)
        .filter((f) => !['Regiment', 'Auxillary Units'].includes(f.entry.name))
        .map((f) => f.entry.id),
    );
    const list = () =>
      forceChoices(b.result().ev, b.top(), (id, c) => (rorForces.has(id) ? ror.id : c));
    const names = list().map((f) => f.name);
    expect(names).toEqual(expect.arrayContaining(['Regiment', 'Auxillary Units']));
    expect(names).toContain('Bloodthirsty Shiver');
    expect(list().find((f) => f.name === 'Bloodthirsty Shiver')!.catalogueId).toBe(ror.id);
    expect(list().find((f) => f.name === 'Regiment')!.catalogueId).toBe(b.catalogueId);
    for (let i = 0; i < 5; i++) b.regiment();
    expect(list().find((f) => f.name === 'Regiment')!.blocked).toBe('Limit of 5 reached');
  });

  it('swaps a pick-one option in one step and says which limit blocks a choice', () => {
    const b = builder('Stormcast Eternals');
    const r1 = b.regiment();
    const kq = b.pick(r1, 'Knight-Questor');
    const trait = b.pick(kq, 'Staunch Defender');
    // Heroic traits are one per army: the others are blocked by their group's limit.
    const other = b.options(kq).find((c) => c.name === 'Shock and Awe')!;
    expect(other.blocked).toBe('Limit of 1 per army reached');
    expect(other.blockedBy).toBe('group');
    b.roster = swapSelection(cat, b.roster, [trait], kq, other.entryId).roster;
    const picked = b
      .result()
      .ev.byId.get(kq)!
      .selections.map((s) => s.state.name);
    expect(picked).toContain('Shock and Awe');
    expect(picked).not.toContain('Staunch Defender');
  });

  it('says where a unit can move, then moves it', () => {
    const b = builder('Stormcast Eternals');
    const r1 = b.regiment();
    const kq = b.pick(r1, 'Knight-Questor');
    b.pick(kq, 'General');
    const r2 = b.regiment();
    const lc = b.pick(r2, 'Lord-Celestant');
    const v = b.pick(r2, 'Vindictors');
    const empty = b.regiment();
    const full = b.regiment();
    b.pick(full, 'Lord-Celestant');
    for (let i = 0; i < 3; i++) b.pick(full, 'Vindictors');
    const aux = b.regiment(AUXILIARY);

    const targets = (id: string) =>
      Object.fromEntries(moveTargets(cat, b.roster, id).map((t) => [t.forceId, t.blocked ?? 'ok']));
    // Not under a Knight-Questor, not into a regiment with no leader yet, not into a full one.
    expect(targets(v)).toEqual({ [full]: 'Regiment is full (4 units)', [aux]: 'ok' });
    // A hero can lead the empty regiment. Judged as if it had left: a second General isn't
    // the reason the Knight-Questor can't go anywhere.
    expect(targets(lc)[empty]).toBe('ok');
    expect(Object.values(targets(kq))).not.toContain('Limit of 1 per army reached');

    b.roster = moveSelection(cat, b.roster, v, aux);
    const node = b.result().ev.byId.get(v)!;
    expect(node.kind === 'selection' && node.parent.id).toBe(aux);
    expect(b.errors().some((e) => e.startsWith('Vindictors'))).toBe(false);
  });

  it('keeps going when a saved entry no longer exists', () => {
    const b = builder('Stormcast Eternals');
    const r1 = b.regiment();
    b.pick(r1, 'Lord-Celestant');
    const broken = structuredClone(b.roster);
    broken.forces[0]!.forces[0]!.selections.push({
      id: 'gone',
      entryId: 'no-such-entry',
      number: 1,
      selections: [],
    });
    const res = evaluate(cat, broken);
    expect(res.issues.some((i) => i.level === 'warning' && i.nodeId === 'gone')).toBe(true);
  });

  it('normalize is idempotent', () => {
    const b = builder('Stormcast Eternals');
    b.setup();
    const r1 = b.regiment();
    b.pick(r1, 'Lord-Celestant');
    b.pick(r1, 'Vindictors');
    const before = JSON.stringify(b.roster);
    expect(JSON.stringify(normalize(cat, structuredClone(b.roster)))).toBe(before);
  });

  it('can start a regiment for every faction and Army of Renown without crashing', () => {
    const armies = cat.ds.catalogues.filter(
      (c) => !c.library && !/Regiments of Renown|Path to Glory|Lores/.test(c.name),
    );
    const slow: string[] = [];
    for (const c of armies) {
      const b = builder(c.name);
      const r1 = b.regiment();
      const hero = b.options(r1)[0];
      if (!hero) continue; // a few Legends-only lists have no heroes in GHB 2025-26
      const t = performance.now();
      b.pick(r1, hero.name);
      const unit = b.options(r1)[0];
      if (unit) b.pick(r1, unit.name);
      b.result();
      if (performance.now() - t > 500) slow.push(c.name);
    }
    expect(slow).toEqual([]);
  });

  it('gives the same results from the per-army browser bundles as from the full data', () => {
    const b = builder('Stormcast Eternals');
    b.setup();
    const r1 = b.regiment();
    const kq = b.pick(r1, 'Knight-Questor');
    b.pick(kq, 'General');
    b.pick(kq, 'Staunch Defender');
    b.pick(r1, 'Reclusians');
    const r2 = b.regiment();
    b.pick(r2, 'Lord-Celestant');
    b.pick(r2, 'Vindictors');
    b.force(r2, 'Gryph-hounds'); // an error, so issues are compared too
    const ror = cat.ds.catalogues.find((c) => /Regiments of Renown/.test(c.name))!;
    const shiver = cat
      .childForces(cat.forceEntry(GHB_2025)!)
      .find((f) => f.entry.name === 'Bloodthirsty Shiver')!;
    b.roster = addForce(cat, b.roster, b.top(), shiver.entry.id, ror.id).roster;

    const skip = (f: BsFile) => /Path to Glory/.test(f.name);
    const pack = <T extends BsFile>(f: T) =>
      hydrateFile<T>(JSON.parse(JSON.stringify(compactFile(f))));
    const small = new Catalog(
      new Dataset(pack(stripForEngine(cat.ds.gameSystem)) as GameSystem, [
        pack(bundleCatalogue(cat.ds, b.catalogueId, { skip })) as Catalogue,
        pack(bundleCatalogue(cat.ds, ror.id, { skip })) as Catalogue,
      ]),
    );
    const summary = (c: Catalog) => {
      const res = evaluate(c, b.roster);
      return {
        total: res.total('points'),
        issues: res.issues.map((i) => i.text).sort(),
        nodes: res.ev.order.map((n) => [
          n.state.name,
          n.state.hidden,
          [...n.state.categories].sort(),
        ]),
      };
    };
    expect(summary(small)).toEqual(summary(cat));
    const names = (c: Catalog) => choices(evaluate(c, b.roster).ev, r1).map((x) => x.name);
    expect(names(small)).toEqual(names(cat));
  });
});
