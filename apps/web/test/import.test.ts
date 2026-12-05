/**
 * Text export and import on the generated browser bundles: lists written in the official app's
 * layout are read back into the same list. Skipped when the data hasn't been built.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { encode as encodeQr } from 'uqr';
import { describe, expect, it } from 'vitest';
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
import { buildRoster, parseList, resolveArmy, splitCount } from '../src/lib/builder/import';
import { listToText } from '../src/lib/builder/text';
import { planRestore, readBackup, toBackup } from '../src/lib/builder/backup';
import { codeFromLink, decodeRoster, encodeRoster } from '../src/lib/builder/share';
import type { BuilderArmy, SavedList } from '../src/lib/builder/types';
import { buildView } from '../src/lib/builder/view';

const dir = resolve(import.meta.dirname, '../../../packages/aos-data/generated/roster');
const hasData = existsSync(join(dir, 'index.json'));
const read = (name: string) => JSON.parse(readFileSync(join(dir, `${name}.json`), 'utf8'));

// A list in the layout the official app exports (curly apostrophes and all), written for this
// test. It names no faction, as some copies of exported lists don't.
const GLOOMSPITE = `Spider Test 1170/2000 pts

Gloomspite Horde
General’s Handbook 2025-26
Drops: 2
Spell Lore - Lore of the Clammy Dank
Manifestation Lore - Dank Manifestations
Battle Tactic Cards: Restless Energy, Intercept and Recover

General’s Regiment
• Webspinner Shaman on Arachnarok Spider (270)
    • General
    • The Clammy Cowl
• Spider Riders (220)
    • Reinforced

Regiment 1
• Webspinner Shaman (100)
    • The Clammy Hand
• Spider Riders (110)

Faction Terrain: Bad Moon Loonshrine

Created with Warhammer Age of Sigmar: The App
App: 1.19.0 | Data: 342`;

describe('list text parsing', () => {
  it('reads the official app layout', () => {
    const p = parseList(GLOOMSPITE);
    expect(p.name).toBe('Spider Test');
    expect(p.limit).toBe(2000);
    expect(p.plain).toEqual(['Gloomspite Horde', 'General’s Handbook 2025-26']);
    expect(p.armyOptions).toEqual([
      { slot: 'Spell Lore', picks: ['Lore of the Clammy Dank'] },
      { slot: 'Manifestation Lore', picks: ['Dank Manifestations'] },
      { slot: 'Battle Tactic Cards', picks: ['Restless Energy', 'Intercept and Recover'] },
    ]);
    expect(p.terrain).toEqual(['Bad Moon Loonshrine']);
    expect(
      p.sections.map((s) => [s.kind, s.units.map((u) => [u.name, u.points, u.options])]),
    ).toEqual([
      [
        'regiment',
        [
          ['Webspinner Shaman on Arachnarok Spider', 270, ['General', 'The Clammy Cowl']],
          ['Spider Riders', 220, ['Reinforced']],
        ],
      ],
      [
        'regiment',
        [
          ['Webspinner Shaman', 100, ['The Clammy Hand']],
          ['Spider Riders', 110, []],
        ],
      ],
    ]);
  });

  it('reads counts written either way round', () => {
    expect(splitCount('Warpfire Thrower ×2')).toEqual({ name: 'Warpfire Thrower', count: 2 });
    expect(splitCount('2x Warpfire Thrower')).toEqual({ name: 'Warpfire Thrower', count: 2 });
    expect(splitCount('Reinforced')).toEqual({ name: 'Reinforced', count: 1 });
  });
});

describe.skipIf(!hasData)('list text import (generated bundles)', () => {
  const index: RosterIndex = hasData ? read('index') : (undefined as never);
  const manifest = hasData ? JSON.parse(readFileSync(join(dir, '../manifest.json'), 'utf8')) : null;
  const armies: BuilderArmy[] = manifest?.armies ?? [];

  const catalogFor = (catalogueId: string) =>
    new Catalog(
      new Dataset(hydrateFile<GameSystem>(read('gamesystem')), [
        hydrateFile<Catalogue>(read(catalogueId)),
        hydrateFile<Catalogue>(read(index.regimentsOfRenownId!)),
      ]),
    );
  const textOf = (cat: Catalog, r: Roster, armyName: string, packId: string) =>
    listToText(buildView(evaluate(cat, r), index), {
      name: r.name,
      armyName,
      battlePack: index.battlePacks.find((b) => b.id === packId)!.name,
    });

  it('reads back a list it wrote: lores, tactics, formation, regiments, enhancements, RoR, terrain', () => {
    const army = armies.find((a) => a.name === 'Skaven')!;
    const cat = catalogFor(army.id);
    const pack = index.battlePacks.at(-1)!.id;
    let r = createRoster(cat, {
      name: 'Round trip',
      catalogueId: army.id,
      forceEntryId: pack,
      costLimits: { points: 2000 },
    });
    const pick = (parent: string, name: string) => {
      const c = choices(evaluate(cat, r).ev, parent).find((x) => x.name === name);
      if (!c) throw new Error(`no choice ${name}`);
      const res = addSelection(cat, r, parent, c.entryId);
      r = res.roster;
      return res.id;
    };
    const top = r.forces[0]!.id;
    pick(pick(top, 'Spell Lore'), 'Lore of Ruin');
    pick(pick(top, 'Manifestation Lore'), 'Manifestations of Doom');
    pick(pick(top, 'Battle Formation'), 'Kill-pack');
    pick(top, 'Gnawhole');
    let view = buildView(evaluate(cat, r), index);
    const cards = view.armyOptions.find((s) => s.name === 'Battle Tactic Cards')!.id;
    pick(cards, 'Smokescreen');
    pick(cards, 'Siege of Ashes');

    const force = (kind: string, name?: string) => {
      const v = buildView(evaluate(cat, r), index);
      const f = v.addable.find((x) => x.kind === kind && (!name || x.name === name))!;
      const res = addForce(cat, r, v.topId, f.entryId, f.catalogueId);
      r = res.roster;
      return res.id;
    };
    const reg1 = force('regiment');
    pick(pick(reg1, 'Clawlord'), 'Warpstone Charm');
    const reg2 = force('regiment');
    const seer = pick(reg2, 'Grey Seer');
    pick(seer, 'General');
    pick(pick(reg2, 'Clanrats'), 'Reinforced');
    pick(force('auxiliary'), 'Stormfiends');
    force('renown', "Brand's Oathbound");

    const text = textOf(cat, r, army.name, pack);
    expect(text).toContain("General's Regiment\n• Grey Seer (110)\n    • General");
    expect(text).toContain('Regiment 1\n• Clawlord');
    expect(text).toContain('    • Warpstone Charm');
    expect(text).toContain('    • Reinforced');
    expect(text).toContain("Regiment of Renown: Brand's Oathbound");
    expect(text).toContain('Faction Terrain: Gnawhole');

    const parsed = parseList(text);
    const found = resolveArmy(parsed, armies, index);
    expect(found.army?.id).toBe(army.id);
    expect(found.battlePackId).toBe(pack);
    const back = buildRoster(cat, index, parsed, {
      catalogueId: army.id,
      armyName: army.name,
      forceEntryId: pack,
    });
    expect(back.unmatched).toEqual([]);
    expect(textOf(cat, back.roster, army.name, pack)).toBe(text);
  });

  it('imports a list exported by the official app', () => {
    const army = armies.find((a) => a.name === 'Gloomspite Gitz')!;
    const cat = catalogFor(army.id);
    const parsed = parseList(GLOOMSPITE);
    const found = resolveArmy(parsed, armies, index);
    expect(found.army).toBeUndefined(); // no faction line: the user picks the army
    expect(index.battlePacks.find((b) => b.id === found.battlePackId)?.name).toBe(
      "General's Handbook 2025-26",
    );
    const { roster, unmatched, repriced } = buildRoster(cat, index, parsed, {
      catalogueId: army.id,
      armyName: army.name,
      forceEntryId: found.battlePackId!,
    });
    expect(unmatched).toEqual([]);
    // Points come from the data, not the text; a difference is reported.
    expect(repriced).toEqual([
      { name: 'Webspinner Shaman on Arachnarok Spider', written: 270, now: 250 },
    ]);
    const view = buildView(evaluate(cat, roster), index);
    expect(view.points).toBe(680);
    expect(view.armyOptions.find((s) => s.name === 'Battle Formation')?.picks).toEqual([
      'Gloomspite Horde',
    ]);
    expect(view.forces.map((f) => f.selections.map((s) => [s.name, s.points, s.details]))).toEqual([
      [
        ['Webspinner Shaman on Arachnarok Spider', 250, ['The Clammy Cowl']],
        ['Spider Riders', 220, ['Reinforced']],
      ],
      [
        ['Webspinner Shaman', 100, ['The Clammy Hand']],
        ['Spider Riders', 110, []],
      ],
    ]);
  });

  it("reports what it can't place instead of guessing", () => {
    const army = armies.find((a) => a.name === 'Skaven')!;
    const cat = catalogFor(army.id);
    const parsed = parseList(
      `Odd list 100/2000 pts\n\nSkaven\nSpell Lore - Lore of Nonsense\n\nRegiment 1\n• Grey Seer (110)\n    • Shiny Hat\n• Bloodthirster (300)`,
    );
    const { unmatched } = buildRoster(cat, index, parsed, {
      catalogueId: army.id,
      armyName: army.name,
      forceEntryId: index.battlePacks.at(-1)!.id,
    });
    expect(unmatched).toEqual([
      'Spell Lore: Lore of Nonsense',
      'Shiny Hat (Grey Seer)',
      'Bloodthirster (Regiment 1)',
    ]);
  });

  it('round-trips a list in every army and Army of Renown (text and share link)', async () => {
    const pack = index.battlePacks.at(-1)!.id;
    const failures: string[] = [];
    let longest = 0;
    for (const army of armies) {
      const cat = catalogFor(army.id);
      let r = createRoster(cat, {
        name: 'Every army',
        catalogueId: army.id,
        forceEntryId: pack,
        costLimits: { points: 2000 },
      });
      const offered = (parent: string) =>
        choices(evaluate(cat, r).ev, parent).filter((c) => !c.blocked);
      const add = (parent: string, entryId: string) => {
        const res = addSelection(cat, r, parent, entryId);
        r = res.roster;
        return res.id;
      };
      // Every army-wide slot with its first option (Configuration toggles aside).
      const top = r.forces[0]!.id;
      const topSelections = () => evaluate(cat, r).ev.root.forces[0]!.selections;
      for (const c of offered(top)) {
        if (/allow legends|^hide /i.test(c.name)) continue;
        if (!topSelections().some((s) => s.data.entryId === c.entryId)) add(top, c.entryId);
      }
      for (const s of topSelections()) {
        const first = offered(s.id)[0];
        if (first) add(s.id, first.entryId);
      }
      // A regiment: its first leader as General, with the first enhancement it can take.
      const view = buildView(evaluate(cat, r), index);
      const reg = view.addable.find((f) => f.kind === 'regiment');
      if (reg) {
        const f = addForce(cat, r, view.topId, reg.entryId, reg.catalogueId);
        r = f.roster;
        const leader = offered(f.id)[0];
        if (leader) {
          const id = add(f.id, leader.entryId);
          const general = offered(id).find((c) => c.name === 'General');
          if (general) add(id, general.entryId);
          const enhancement = offered(id).find((c) => /heroic|artefact/i.test(c.groups[0] ?? ''));
          if (enhancement) add(id, enhancement.entryId);
        }
      }
      const name = army.name;
      const text = textOf(cat, r, name, pack);
      const back = buildRoster(cat, index, parseList(text), {
        catalogueId: army.id,
        armyName: army.name,
        forceEntryId: pack,
      });
      const again = textOf(cat, back.roster, name, pack);
      if (back.unmatched.length || again !== text)
        failures.push(`${name}: ${back.unmatched.join('; ') || 'text differs'}`);

      const code = await encodeRoster(r);
      longest = Math.max(longest, code.length);
      const shared = await decodeRoster(code);
      if (textOf(cat, shared, name, pack) !== text) failures.push(`${name}: share link differs`);
    }
    expect(failures).toEqual([]);
    // Short enough for any chat app or browser (URLs up to ~2,000 characters are safe).
    expect(longest).toBeLessThan(1000);
  });

  it('keeps a full 2,000-point list short in a share link', async () => {
    const army = armies.find((a) => a.name === 'Skaven')!;
    const cat = catalogFor(army.id);
    const text = `Big 2000/2000 pts\n\nSkaven\n\n${Array.from(
      { length: 4 },
      (_, i) =>
        `Regiment ${i + 1}\n• Grey Seer (110)\n• Clanrats (150)\n    • Reinforced\n• Stormvermin (110)\n• Clanrats (150)`,
    ).join('\n\n')}`;
    const { roster } = buildRoster(cat, index, parseList(text), {
      catalogueId: army.id,
      armyName: army.name,
      forceEntryId: index.battlePacks.at(-1)!.id,
    });
    const code = await encodeRoster(roster);
    expect(code.length).toBeLessThan(1500);
    expect((await decodeRoster(code)).forces[0]!.forces).toHaveLength(4);
    // Its QR code stays small enough to scan off a phone screen (version 25 is 117 modules).
    const qr = encodeQr(`https://sieg20.github.io/Sigmarnuts/lists/import#${code}`, { ecc: 'L' });
    expect(qr.version).toBeLessThanOrEqual(25);
  });
});

describe('pasted share links', () => {
  const code = '1.' + 'aB3_-x'.repeat(5);
  it('finds the code in a link, from any copy of the app', () => {
    expect(codeFromLink(`https://sieg20.github.io/Sigmarnuts/lists/import#${code}`)).toBe(code);
    expect(codeFromLink(`  http://localhost:3000/lists/import#${code}\n`)).toBe(code);
    expect(codeFromLink(code)).toBe(code);
  });
  it("doesn't take a list written as text for a link", () => {
    expect(codeFromLink('My list 2000/2000 pts\n\nSkaven')).toBeNull();
    expect(codeFromLink('Skaven')).toBeNull();
    expect(codeFromLink('')).toBeNull();
  });
});

describe('list backups', () => {
  const list = (id: string, updatedAt: number) =>
    ({
      id,
      updatedAt,
      createdAt: 0,
      roster: { id, name: id, gameSystemId: 'gs', costLimits: {}, forces: [] },
      summary: { armyName: 'A', battlePack: 'B', points: 0, limit: 2000, errors: 0 },
    }) as SavedList;

  it('writes and reads every list', () => {
    const lists = [list('a', 1), list('b', 2)];
    expect(readBackup(toBackup(lists))).toEqual(lists);
  });

  it('rejects files that are not backups', () => {
    expect(() => readBackup('not json')).toThrow(/isn't JSON/);
    expect(() => readBackup('{"lists": []}')).toThrow(/isn't a list backup/);
  });

  it('adds new lists, replaces older copies and keeps newer local edits', () => {
    const plan = planRestore(
      [list('new', 5), list('older-here', 5), list('newer-here', 5)],
      [list('older-here', 1), list('newer-here', 9)],
    );
    expect(plan.write.map((l) => l.id)).toEqual(['new', 'older-here']);
    expect([plan.added, plan.updated, plan.skipped]).toEqual([1, 1, 1]);
  });
});
