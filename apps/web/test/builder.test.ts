/**
 * The list builder's view model and text export, on the generated browser bundles (what the
 * app actually loads). Skipped when the data hasn't been built (`npm run data:build`).
 */
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Army, Core, RosterIndex } from '@aos/aos-data/schema';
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
import { buildDetailIndex } from '../src/lib/builder/details';
import { tickAllowLegends } from '../src/lib/builder/legends';
import { listToText } from '../src/lib/builder/text';
import { buildView } from '../src/lib/builder/view';

const dir = resolve(import.meta.dirname, '../../../packages/aos-data/generated/roster');
const hasData = existsSync(join(dir, 'index.json'));
const read = (name: string) => JSON.parse(readFileSync(join(dir, `${name}.json`), 'utf8'));

describe.skipIf(!hasData)('list builder view (generated bundles)', () => {
  let index: RosterIndex;
  let cat: Catalog;
  let armyId: string;

  const load = (army: string) => {
    const manifest = JSON.parse(readFileSync(join(dir, '../manifest.json'), 'utf8'));
    const id: string = manifest.armies.find((a: { name: string }) => a.name === army).id;
    const c = new Catalog(
      new Dataset(hydrateFile<GameSystem>(read('gamesystem')), [
        hydrateFile<Catalogue>(read(id)),
        hydrateFile<Catalogue>(read(index.regimentsOfRenownId!)),
      ]),
    );
    return { id, cat: c };
  };

  beforeAll(() => {
    index = read('index');
    ({ id: armyId, cat } = load('Stormcast Eternals'));
  });

  const pickIn = (c: Catalog, r: Roster, parent: string, name: string) => {
    const x = choices(evaluate(c, r).ev, parent).find((y) => y.name === name);
    if (!x) throw new Error(`no choice ${name}`);
    return addSelection(c, r, parent, x.entryId);
  };
  const pick = (r: Roster, parent: string, name: string) => pickIn(cat, r, parent, name);
  const newList = (c: Catalog, catalogueId: string) =>
    createRoster(c, {
      name: 'Test list',
      catalogueId,
      forceEntryId: index.battlePacks.at(-1)!.id,
      costLimits: { points: 2000 },
    });

  it('auto-adds the fixed weapons of every manifestation in a lore (Primal Energy)', () => {
    let r = newList(cat, armyId);
    const top = buildView(evaluate(cat, r), index).topId;
    const lore = pick(r, top, 'Manifestation Lore');
    r = pickIn(cat, lore.roster, lore.id, 'Primal Energy').roster;
    // The Burning Head's Flaming Maw repeats its "exactly 1" constraint in the data; that used
    // to make the auto-add flip between 2 and 0 and leave both weapons missing.
    const issues = buildView(evaluate(cat, r), index).issues.map((i) => i.text);
    expect(issues.filter((t) => /Burning Head|Lifeswarm|Gnashing/.test(t))).toEqual([]);
  });

  it('knows which battle packs each army can use', () => {
    const manifest = JSON.parse(readFileSync(join(dir, '../manifest.json'), 'utf8'));
    const id = (name: string): string =>
      manifest.armies.find((a: { name: string }) => a.name === name).id;
    expect(index.battlePacksByArmy[armyId]).toEqual(index.battlePacks.map((p) => p.id));
    // No battle pack lists these Path to Glory Armies of Renown.
    expect(index.battlePacksByArmy[id('Ogor Mawtribes - Beastclaw Alfrostun')]).toEqual([]);
  });

  it('ticks Allow Legends so a Legends army can pick a leader', () => {
    const beasts = load('Beasts of Chaos');
    const r = newList(beasts.cat, beasts.id);
    const leaders = (x: Roster) => {
      const reg = addForce(beasts.cat, x, x.forces[0]!.id, '376a-6b97-8699-dd59');
      return choices(evaluate(beasts.cat, reg.roster).ev, reg.id).map((c) => c.name);
    };
    expect(leaders(r)).toEqual([]);
    const ticked = tickAllowLegends(beasts.cat, r);
    expect(leaders(ticked)).toContain('Beastlord');
    expect(tickAllowLegends(beasts.cat, ticked)).toBe(ticked);
  });

  it('lets Lord Skreech Verminking take a Master Moulder into his regiment', () => {
    const skaven = load('Skaven');
    let r = newList(skaven.cat, skaven.id);
    const view = buildView(evaluate(skaven.cat, r), index);
    const reg = view.addable.find((f) => f.kind === 'regiment')!;
    const regOf = (leader: string) => {
      const f = addForce(skaven.cat, r, view.topId, reg.entryId, reg.catalogueId);
      r = pickIn(skaven.cat, f.roster, f.id, leader).roster;
      return choices(evaluate(skaven.cat, r).ev, f.id).map((c) => c.name);
    };
    // Skreech lets any Skaven hero join (his data adds the permission to heroes that mark
    // themselves as non-leaders, a two-step chain); a Clawlord doesn't.
    expect(regOf('Lord Skreech Verminking')).toContain('Master Moulder');
    expect(regOf('Clawlord')).not.toContain('Master Moulder');
  });

  it('describes a list: forces, units, picks, issues and a text export', () => {
    const pack = index.battlePacks.at(-1)!;
    let r = newList(cat, armyId);

    let view = buildView(evaluate(cat, r), index);
    // The battle pack's hint for another app's UI is dropped; the engine's own rule stays.
    expect(view.issues.map((i) => i.text)).toContain(
      'Your army needs at least 1 Regiment (it has 0).',
    );
    expect(view.issues.some((i) => /Forces selector/.test(i.text))).toBe(false);
    const kinds = view.addable.map((f) => f.kind);
    expect(kinds).toEqual(expect.arrayContaining(['regiment', 'auxiliary', 'renown']));
    expect(view.addable.find((f) => f.kind === 'regiment')!.catalogueId).toBe(armyId);

    const reg = view.addable.find((f) => f.kind === 'regiment')!;
    const added = addForce(cat, r, view.topId, reg.entryId, reg.catalogueId);
    r = added.roster;
    const kq = pick(r, added.id, 'Knight-Questor');
    r = kq.roster;
    r = pick(r, kq.id, 'General').roster;
    r = pick(r, added.id, 'Reclusians').roster;

    view = buildView(evaluate(cat, r), index);
    const regiment = view.forces[0]!;
    expect(regiment.label).toBe('Regiment 1');
    expect(regiment.selections.map((s) => s.name)).toEqual(['Knight-Questor', 'Reclusians']);
    expect(regiment.selections[0]!.general).toBe(true);
    expect(regiment.selections[1]!.models).toBe(3);
    expect(regiment.points).toBe(240);
    expect(view.points).toBe(240);

    const text = listToText(view, {
      name: 'Test list',
      armyName: 'Stormcast Eternals',
      battlePack: pack.name,
    });
    // The official app's layout: the General's regiment first, enhancements etc. under units.
    expect(text.split('\n').slice(0, 5)).toEqual([
      'Test list 240/2000 pts',
      '',
      'Stormcast Eternals',
      pack.name,
      'Drops: 1',
    ]);
    expect(text).toContain("General's Regiment\n• Knight-Questor (100)\n    • General\n");
    expect(text).toContain('• Reclusians (140)');
  });

  /** The detail index a list of this army gets in the browser. */
  const detailsFor = (slug: string, parent?: string) => {
    const army = (s: string): Army =>
      JSON.parse(readFileSync(join(dir, `../armies/${s}.json`), 'utf8'));
    const core: Core = JSON.parse(readFileSync(join(dir, '../core.json'), 'utf8'));
    return buildDetailIndex([army(slug), ...(parent ? [army(parent)] : [])], core);
  };

  it('describes every army option, enhancement and Regiment of Renown in every army', () => {
    const manifest = JSON.parse(readFileSync(join(dir, '../manifest.json'), 'utf8'));
    const gs = read('gamesystem');
    const ror = read(index.regimentsOfRenownId!);
    const missing: string[] = [];
    for (const a of manifest.armies as {
      id: string;
      slug: string;
      name: string;
      parent?: string;
    }[]) {
      const details = detailsFor(a.slug, a.parent);
      const enhancementTables = new Set(
        [a.slug, a.parent]
          .filter((s): s is string => !!s)
          .flatMap(
            (s) => JSON.parse(readFileSync(join(dir, `../armies/${s}.json`), 'utf8')).enhancements,
          )
          .map((t: { name: string }) => t.name),
      );
      const c = new Catalog(
        new Dataset(hydrateFile<GameSystem>(structuredClone(gs)), [
          hydrateFile<Catalogue>(read(a.id)),
          hydrateFile<Catalogue>(structuredClone(ror)),
        ]),
      );
      const check = (x: { name: string; entryId: string }) => {
        if (!details.has(x.entryId)) missing.push(`${a.name}: ${x.name}`);
      };
      let r = newList(c, a.id);
      const top = buildView(evaluate(c, r), index).topId;
      for (const x of choices(evaluate(c, r).ev, top))
        r = addSelection(c, r, top, x.entryId).roster;
      const view = buildView(evaluate(c, r), index);
      const ev = evaluate(c, r).ev;
      // Battle formation, spell / prayer / manifestation lores, battle tactic cards.
      for (const s of view.armyOptions) choices(ev, s.id).forEach(check);
      view.addable.filter((f) => f.kind === 'renown').forEach(check);
      // Heroic traits, artefacts and other enhancements, on the heroes a regiment can start with.
      const reg = view.addable.find((f) => f.kind === 'regiment');
      if (!reg) continue;
      const f = addForce(c, r, top, reg.entryId, reg.catalogueId);
      for (const h of choices(evaluate(c, f.roster).ev, f.id)) {
        const added = addSelection(c, f.roster, f.id, h.entryId);
        for (const x of choices(evaluate(c, added.roster).ev, added.id))
          if (enhancementTables.has(x.groups[0] ?? '')) check(x);
      }
    }
    // The Iron March offers its one prayer (not the lore) as the choice; see DATA.md.
    expect([...new Set(missing)]).toEqual(['Cities of Sigmar - The Iron March: The Chant of Iron']);
  });

  it('shows what a manifestation lore summons, faction and universal', () => {
    const skaven = detailsFor('skaven');
    const summons = (name: string) => {
      const d = [...skaven.values()].find((x) => x.kind === 'option' && x.option.name === name);
      return d?.kind === 'option' ? d.summons.map((s) => [s.unit.name, s.href]) : undefined;
    };
    expect(summons('Manifestations of Doom')).toEqual(
      expect.arrayContaining([['Bell of Doom', '/army/skaven/unit/bell-of-doom']]),
    );
    expect(summons('Primal Energy')?.map(([n]) => n)).toContain('The Burning Head');
    expect(summons('Primal Energy')?.[0]?.[1]).toMatch(/^\/rules\/unit\//);
  });
});
