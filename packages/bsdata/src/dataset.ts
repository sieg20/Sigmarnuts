import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseBsXml } from './parse.ts';
import type {
  BsFile,
  Catalogue,
  CategoryEntry,
  EntryLink,
  ForceEntry,
  GameSystem,
  InfoGroup,
  InfoLink,
  Profile,
  Rule,
  SelectionEntry,
  SelectionEntryGroup,
} from './types.ts';

/** Anything addressable by id that a link can point at. */
export type Linkable =
  SelectionEntry | SelectionEntryGroup | Profile | Rule | InfoGroup | CategoryEntry | ForceEntry;

/** A selection entry or group reached through an entry link, with the link's overrides merged in. */
export type ResolvedEntry = (SelectionEntry | SelectionEntryGroup) & {
  /** The entry link this came through, if any. */
  link?: EntryLink;
  kind: 'selectionEntry' | 'selectionEntryGroup';
};

interface FileIndex {
  file: BsFile;
  byId: Map<string, Linkable>;
  /** ids seen more than once in this file (first one wins). */
  duplicateIds: string[];
}

function indexFile(file: BsFile): FileIndex {
  const byId = new Map<string, Linkable>();
  const duplicateIds: string[] = [];
  const add = (node: Linkable) => {
    if (!node.id) return;
    if (byId.has(node.id)) duplicateIds.push(node.id);
    else byId.set(node.id, node);
  };

  const walkEntry = (e: SelectionEntry | SelectionEntryGroup | EntryLink) => {
    // Entry links are not targets themselves, but their inline children can be.
    if (!('targetId' in e)) add(e);
    e.profiles.forEach(add);
    e.rules.forEach(add);
    e.infoGroups.forEach(walkInfoGroup);
    e.selectionEntries.forEach(walkEntry);
    e.selectionEntryGroups.forEach(walkEntry);
    e.entryLinks.forEach(walkEntry);
  };
  const walkInfoGroup = (g: InfoGroup) => {
    add(g);
    g.profiles.forEach(add);
    g.rules.forEach(add);
    g.infoGroups.forEach(walkInfoGroup);
  };
  const walkForce = (f: ForceEntry) => {
    add(f);
    f.forceEntries.forEach(walkForce);
  };

  // Shared (link-target) collections first so they win over nested duplicates.
  file.sharedSelectionEntries.forEach(walkEntry);
  file.sharedSelectionEntryGroups.forEach(walkEntry);
  file.sharedProfiles.forEach(add);
  file.sharedRules.forEach(add);
  file.sharedInfoGroups.forEach(walkInfoGroup);
  file.categoryEntries.forEach(add);
  file.forceEntries.forEach(walkForce);
  file.selectionEntries.forEach(walkEntry);
  file.entryLinks.forEach(walkEntry);
  file.rules.forEach(add);
  return { file, byId, duplicateIds };
}

/**
 * All parsed files of one game system plus lookup helpers.
 *
 * Id resolution follows BattleScribe: a catalogue sees its own ids, then the catalogues it links
 * to (transitively), then the game system.
 */
export class Dataset {
  readonly gameSystem: GameSystem;
  readonly catalogues: Catalogue[];
  private readonly indexes = new Map<string, FileIndex>();
  private readonly scopeCache = new Map<string, FileIndex[]>();

  constructor(gameSystem: GameSystem, catalogues: Catalogue[]) {
    this.gameSystem = gameSystem;
    this.catalogues = catalogues;
    this.indexes.set(gameSystem.id, indexFile(gameSystem));
    for (const c of catalogues) this.indexes.set(c.id, indexFile(c));
  }

  /** Load every `.gst` / `.cat` in a directory. */
  static fromDirectory(dir: string): Dataset {
    const names = readdirSync(dir).filter((n) => n.endsWith('.gst') || n.endsWith('.cat'));
    const files = names.map((n) => parseBsXml(readFileSync(join(dir, n), 'utf8'), n));
    const systems = files.filter((f): f is GameSystem => f.kind === 'gameSystem');
    if (systems.length !== 1)
      throw new Error(`Expected one .gst in ${dir}, found ${systems.length}`);
    const catalogues = files.filter((f): f is Catalogue => f.kind === 'catalogue');
    return new Dataset(systems[0]!, catalogues);
  }

  catalogue(idOrName: string): Catalogue | undefined {
    return this.catalogues.find((c) => c.id === idOrName || c.name === idOrName);
  }

  /** Files whose ids are visible from `fileId`, in lookup order. */
  scope(fileId: string): FileIndex[] {
    const cached = this.scopeCache.get(fileId);
    if (cached) return cached;
    const order: FileIndex[] = [];
    const seen = new Set<string>();
    const visit = (id: string) => {
      if (seen.has(id)) return;
      seen.add(id);
      const idx = this.indexes.get(id);
      if (!idx) return;
      order.push(idx);
      for (const link of idx.file.catalogueLinks) visit(link.targetId);
    };
    visit(fileId);
    visit(this.gameSystem.id);
    this.scopeCache.set(fileId, order);
    return order;
  }

  /** Look up any id as seen from a file. */
  lookup(fileId: string, id: string): Linkable | undefined {
    for (const idx of this.scope(fileId)) {
      const hit = idx.byId.get(id);
      if (hit) return hit;
    }
    return undefined;
  }

  /** The file that defines `id`, searching from `fileId`'s scope. */
  ownerOf(fileId: string, id: string): BsFile | undefined {
    for (const idx of this.scope(fileId)) if (idx.byId.has(id)) return idx.file;
    return undefined;
  }

  categoryName(fileId: string, id: string): string | undefined {
    return this.lookup(fileId, id)?.name;
  }

  /** Resolve an entry link to its target with the link's overrides applied. */
  resolveEntryLink(fileId: string, link: EntryLink): ResolvedEntry | undefined {
    const target = this.lookup(fileId, link.targetId) as SelectionEntry | SelectionEntryGroup;
    if (!target) return undefined;
    const costs = [...target.costs];
    for (const c of link.costs) {
      const i = costs.findIndex((x) => x.typeId === c.typeId);
      if (i >= 0) costs[i] = c;
      else costs.push(c);
    }
    return {
      ...target,
      kind: link.type,
      hidden: link.hidden || target.hidden,
      costs,
      constraints: [...target.constraints, ...link.constraints],
      modifiers: [...target.modifiers, ...link.modifiers],
      modifierGroups: [...target.modifierGroups, ...link.modifierGroups],
      categoryLinks: [...target.categoryLinks, ...link.categoryLinks],
      profiles: [...target.profiles, ...link.profiles],
      rules: [...target.rules, ...link.rules],
      infoLinks: [...target.infoLinks, ...link.infoLinks],
      infoGroups: [...target.infoGroups, ...link.infoGroups],
      selectionEntries: [...target.selectionEntries, ...link.selectionEntries],
      selectionEntryGroups: [...target.selectionEntryGroups, ...link.selectionEntryGroups],
      entryLinks: [...target.entryLinks, ...link.entryLinks],
      link,
    } as ResolvedEntry;
  }

  /** Resolve an info link to the profile / rule / info group it points at. */
  resolveInfoLink(fileId: string, link: InfoLink): Profile | Rule | InfoGroup | undefined {
    return this.lookup(fileId, link.targetId) as Profile | Rule | InfoGroup | undefined;
  }

  /**
   * Children of an entry/group as resolved entries: inline entries, inline groups and links.
   * Order: entries, groups, links (sortIndex is left to the caller).
   */
  children(
    fileId: string,
    e: SelectionEntry | SelectionEntryGroup | ResolvedEntry,
  ): ResolvedEntry[] {
    const out: ResolvedEntry[] = [];
    for (const c of e.selectionEntries) out.push({ ...c, kind: 'selectionEntry' });
    for (const g of e.selectionEntryGroups) out.push({ ...g, kind: 'selectionEntryGroup' });
    for (const l of e.entryLinks) {
      const r = this.resolveEntryLink(fileId, l);
      if (r) out.push(r);
    }
    return out;
  }

  /** Diagnostics: ids defined more than once within a single file. */
  duplicateIds(): Record<string, string[]> {
    const out: Record<string, string[]> = {};
    for (const idx of this.indexes.values()) {
      if (idx.duplicateIds.length) out[idx.file.fileName] = idx.duplicateIds;
    }
    return out;
  }
}
