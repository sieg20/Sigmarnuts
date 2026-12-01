/**
 * The list builder's view model and text export, on the generated browser bundles (what the
 * app actually loads). Skipped when the data hasn't been built (`npm run data:build`).
 */
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import type { RosterIndex } from '@aos/aos-data/schema';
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
    expect(text).toContain(`Stormcast Eternals · ${pack.name} · 240/2000 pts`);
    expect(text).toContain('Regiment 1 [240]');
    expect(text).toContain('  Knight-Questor [100]: General');
    expect(text).toContain('  Reclusians (3) [140]');
  });
});
