/**
 * Definition lookups over a `Dataset`: what can be selected under a force or a selection, and
 * which definition a saved selection points at. Results are cached so object identity is stable
 * (the engine compares definitions by reference).
 */
import type {
  CategoryEntry,
  Dataset,
  ForceEntry,
  ForceEntryLink,
  ResolvedEntry,
  SelectionEntry,
  SelectionEntryGroup,
} from '@aos/bsdata';

/** A selectable entry or a group of them, as a child of some parent definition. */
export interface DefNode {
  kind: 'entry' | 'group';
  /** What a saved selection stores: the link id, or the inline entry's id. */
  id: string;
  /** The entry with link overrides merged in. `entry.id` is the target's id. */
  entry: ResolvedEntry;
  /** Groups between the parent and this node, outermost first. */
  groups: DefNode[];
  /** Catalogue scope used to resolve this node's children. */
  fileId: string;
  /** Ids a condition `childId` can use to mean this node: link id, target id, group ids. */
  ids: string[];
}

export interface ForceDef {
  entry: ForceEntry;
  link?: ForceEntryLink;
}

export class Catalog {
  readonly ds: Dataset;
  private childCache = new WeakMap<object, DefNode[]>();
  private rootCache = new Map<string, DefNode[]>();
  private forceIndex = new Map<string, ForceEntry>();
  private categoryCache = new Map<string, CategoryEntry[]>();

  constructor(ds: Dataset) {
    this.ds = ds;
    const walk = (f: ForceEntry) => {
      this.forceIndex.set(f.id, f);
      f.forceEntries.forEach(walk);
    };
    ds.gameSystem.forceEntries.forEach(walk);
    for (const c of ds.catalogues) c.forceEntries.forEach(walk);
  }

  get gameSystemId() {
    return this.ds.gameSystem.id;
  }

  forceEntry(id: string): ForceEntry | undefined {
    return this.forceIndex.get(id);
  }

  /**
   * Categories with limits of their own, visible from a catalogue (the first definition of an id
   * wins). Upstream uses them for heroes that may only join regiments led by certain leaders:
   * "Stormcast Exemplar: none in a force, or 1 if its leader is Lord-Imperatant, ...".
   */
  limitedCategories(catalogueId: string): CategoryEntry[] {
    let out = this.categoryCache.get(catalogueId);
    if (!out) {
      const seen = new Set<string>();
      out = [];
      for (const idx of this.ds.scope(catalogueId))
        for (const c of idx.file.categoryEntries) {
          if (seen.has(c.id)) continue;
          seen.add(c.id);
          if (c.constraints.length) out.push(c);
        }
      this.categoryCache.set(catalogueId, out);
    }
    return out;
  }

  /** Top-level force entries (battle packs). */
  rootForces(): ForceEntry[] {
    return this.ds.gameSystem.forceEntries;
  }

  /** Child forces a force can contain: its inline force entries and force entry links. */
  childForces(parent: ForceEntry): ForceDef[] {
    const out: ForceDef[] = parent.forceEntries.map((entry) => ({ entry }));
    for (const link of parent.forceEntryLinks) {
      const entry = this.forceIndex.get(link.targetId);
      if (entry) out.push({ entry, link });
    }
    return out;
  }

  /** Expand resolved children into DefNodes (groups keep their own children lazily). */
  private toNodes(fileId: string, items: ResolvedEntry[], groups: DefNode[]): DefNode[] {
    return items.map((entry) => {
      const id = entry.link?.id ?? entry.id;
      const groupIds = groups.flatMap((g) => g.ids);
      return {
        kind: entry.kind === 'selectionEntryGroup' ? 'group' : 'entry',
        id,
        entry,
        groups,
        fileId,
        ids: [...new Set([id, entry.id, ...groupIds])],
      };
    });
  }

  /** Direct children of an entry or group definition (entries and groups). */
  children(node: DefNode): DefNode[] {
    let cached = this.childCache.get(node);
    if (!cached) {
      const groups = node.kind === 'group' ? [...node.groups, node] : [];
      cached = this.toNodes(node.fileId, this.ds.children(node.fileId, node.entry), groups);
      this.childCache.set(node, cached);
    }
    return cached;
  }

  /** Selectable entries under a definition, looking through groups. */
  entries(nodes: DefNode[]): DefNode[] {
    const out: DefNode[] = [];
    const visit = (n: DefNode) => {
      if (n.kind === 'entry') out.push(n);
      else this.children(n).forEach(visit);
    };
    nodes.forEach(visit);
    return out;
  }

  /**
   * Root entries available in a force using `catalogueId`: the catalogue's root entries, those
   * of catalogues it imports root entries from, and the game system's.
   */
  roots(catalogueId: string): DefNode[] {
    let cached = this.rootCache.get(catalogueId);
    if (cached) return cached;
    const items: ResolvedEntry[] = [];
    const seen = new Set<string>();
    const addFile = (fileId: string) => {
      if (seen.has(fileId)) return;
      seen.add(fileId);
      const file =
        fileId === this.ds.gameSystem.id ? this.ds.gameSystem : this.ds.catalogue(fileId);
      if (!file) return;
      for (const e of file.selectionEntries) items.push({ ...e, kind: 'selectionEntry' });
      for (const l of file.entryLinks) {
        const r = this.ds.resolveEntryLink(catalogueId, l);
        if (r) items.push(r);
      }
      for (const link of file.catalogueLinks) if (link.importRootEntries) addFile(link.targetId);
    };
    addFile(catalogueId);
    addFile(this.ds.gameSystem.id);
    cached = this.toNodes(catalogueId, items, []);
    this.rootCache.set(catalogueId, cached);
    return cached;
  }

  /** Find the entry a saved selection points at among `candidates` (searching groups). */
  find(candidates: DefNode[], entryId: string): DefNode | undefined {
    for (const n of candidates) {
      if (n.kind === 'entry' && n.id === entryId) return n;
    }
    for (const n of candidates) {
      if (n.kind === 'group') {
        const hit = this.find(this.children(n), entryId);
        if (hit) return hit;
      }
    }
    return undefined;
  }

  /** Children of a selection's definition. */
  selectionChildren(def: DefNode): DefNode[] {
    return this.children(def);
  }
}

export type { SelectionEntry, SelectionEntryGroup };
