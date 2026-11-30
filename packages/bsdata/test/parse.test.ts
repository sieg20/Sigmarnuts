import { describe, expect, it } from 'vitest';
import { Dataset, parseBsXml, type Catalogue, type GameSystem } from '../src/index.ts';

const GST = `<?xml version="1.0" encoding="UTF-8"?>
<gameSystem name="Test" id="gs" revision="3" battleScribeVersion="2.03" type="gameSystem">
  <costTypes><costType name="pts" id="points" defaultCostLimit="0" hidden="false"/></costTypes>
  <categoryEntries><categoryEntry name="HERO" id="cat-hero" hidden="false"/></categoryEntries>
  <sharedRules><rule name="Ward" id="r-ward" hidden="false"><description>Roll a dice&apos;s worth</description></rule></sharedRules>
</gameSystem>`;

const CAT = `<?xml version="1.0" encoding="UTF-8"?>
<catalogue name="Army" id="cat" revision="7" library="false" gameSystemId="gs" type="catalogue">
  <entryLinks>
    <entryLink name="Hero" id="link1" hidden="false" targetId="e-hero" type="selectionEntry">
      <costs><cost name="pts" typeId="points" value="150"/></costs>
    </entryLink>
  </entryLinks>
  <sharedSelectionEntries>
    <selectionEntry name="Hero" id="e-hero" hidden="false" type="unit">
      <costs><cost name="pts" typeId="points" value="100"/></costs>
      <categoryLinks><categoryLink name="HERO" id="cl" targetId="cat-hero" primary="true" hidden="false"/></categoryLinks>
      <constraints><constraint id="c1" field="selections" scope="roster" type="max" value="1"/></constraints>
      <modifiers><modifier field="hidden" type="set" value="true"/></modifiers>
      <profiles>
        <profile name="Hero" id="p1" hidden="false" typeId="t" typeName="Unit">
          <characteristics><characteristic name="Move" typeId="m">5&quot;</characteristic><characteristic name="Save" typeId="s"/></characteristics>
        </profile>
      </profiles>
    </selectionEntry>
  </sharedSelectionEntries>
</catalogue>`;

describe('parseBsXml', () => {
  const gs = parseBsXml(GST, 'test.gst') as GameSystem;
  const cat = parseBsXml(CAT, 'test.cat') as Catalogue;

  it('reads the root kind and coerces attributes', () => {
    expect(gs.kind).toBe('gameSystem');
    expect(gs.revision).toBe(3);
    expect(cat.kind).toBe('catalogue');
    expect(cat.library).toBe(false);
    expect(cat.fileName).toBe('test.cat');
  });

  it('flattens containers and defaults missing lists to []', () => {
    const hero = cat.sharedSelectionEntries[0]!;
    expect(hero.profiles).toHaveLength(1);
    expect(hero.selectionEntries).toEqual([]);
    expect(hero.constraints[0]).toMatchObject({ type: 'max', value: 1, scope: 'roster' });
  });

  it('keeps modifier values as strings but numbers elsewhere', () => {
    const hero = cat.sharedSelectionEntries[0]!;
    expect(hero.modifiers[0]!.value).toBe('true');
    expect(hero.costs[0]!.value).toBe(100);
  });

  it('decodes entities and reads text-valued elements', () => {
    expect(gs.sharedRules[0]!.description).toBe("Roll a dice's worth");
    const ch = cat.sharedSelectionEntries[0]!.profiles[0]!.characteristics;
    expect(ch[0]).toMatchObject({ name: 'Move', value: '5"' });
    expect(ch[1]!.value).toBe('');
  });
});

describe('Dataset', () => {
  const ds = new Dataset(parseBsXml(GST, 'test.gst') as GameSystem, [
    parseBsXml(CAT, 'test.cat') as Catalogue,
  ]);

  it('resolves entry links with link costs overriding target costs', () => {
    const r = ds.resolveEntryLink('cat', ds.catalogues[0]!.entryLinks[0]!)!;
    expect(r.name).toBe('Hero');
    expect(r.costs).toEqual([{ name: 'pts', typeId: 'points', value: 150 }]);
    expect(r.link?.id).toBe('link1');
  });

  it('looks up ids through the game system', () => {
    expect(ds.categoryName('cat', 'cat-hero')).toBe('HERO');
    expect(ds.lookup('cat', 'r-ward')?.name).toBe('Ward');
    expect(ds.lookup('cat', 'missing')).toBeUndefined();
  });
});

describe('parseBsXml attribute/container name clashes', () => {
  it('keeps the repeats attribute of <repeat> and the <repeats> container of <modifier>', () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<catalogue name="A" id="a" revision="1" library="false" gameSystemId="gs" type="catalogue">
  <selectionEntries>
    <selectionEntry name="Unit" id="u" hidden="false" type="unit">
      <modifiers>
        <modifier type="increment" field="c1" value="5">
          <repeats><repeat field="selections" scope="root-entry" value="1" repeats="2" childId="x" shared="true" roundUp="false"/></repeats>
        </modifier>
      </modifiers>
      <entryLinks/>
    </selectionEntry>
  </selectionEntries>
</catalogue>`;
    const c = parseBsXml(xml, 'a.cat') as Catalogue;
    const e = c.selectionEntries[0]!;
    expect(e.entryLinks).toEqual([]);
    expect(e.modifiers[0]!.repeats[0]!.repeats).toBe(2);
    expect(e.modifiers[0]!.repeats[0]!.value).toBe(1);
  });
});
