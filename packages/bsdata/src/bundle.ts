/**
 * Self-contained per-army files for the browser.
 *
 * A catalogue links to libraries that link to more libraries (Lores and Path to Glory link to
 * every faction), so shipping its link closure means shipping nearly everything. Instead this
 * follows only the entry links actually reachable from the army's root entries, resolving each
 * one exactly as the engine would (from the army catalogue's scope), and puts every target into
 * one catalogue with the army's id. With the game system next to it, the engine sees the same
 * entries as with the full dataset.
 */
import type { Dataset } from './dataset.ts';
import { stripForEngine } from './strip.ts';
import type {
  BsFile,
  Catalogue,
  CategoryEntry,
  EntryLink,
  SelectionEntry,
  SelectionEntryGroup,
} from './types.ts';

export interface BundleOptions {
  /** Leave out a file's content entirely (e.g. Path to Glory catalogues). */
  skip?: (file: BsFile) => boolean;
}

type Entryish = SelectionEntry | SelectionEntryGroup | EntryLink;

export function bundleCatalogue(
  ds: Dataset,
  catalogueId: string,
  o: BundleOptions = {},
): Catalogue {
  const army = ds.catalogue(catalogueId);
  if (!army) throw new Error(`No catalogue ${catalogueId}`);
  const skip = (f: BsFile | undefined) => !f || (o.skip?.(f) ?? false);

  const sharedEntries: SelectionEntry[] = [];
  const sharedGroups: SelectionEntryGroup[] = [];
  const seenTargets = new Set<string>();

  const visit = (e: Entryish) => {
    e.selectionEntries.forEach(visit);
    e.selectionEntryGroups.forEach(visit);
    e.entryLinks.forEach(visitLink);
  };
  const visitLink = (l: EntryLink) => {
    visit(l);
    if (seenTargets.has(l.targetId)) return;
    seenTargets.add(l.targetId);
    const owner = ds.ownerOf(catalogueId, l.targetId);
    if (skip(owner)) return;
    const target = ds.lookup(catalogueId, l.targetId) as SelectionEntry | SelectionEntryGroup;
    if (!target) return;
    // Game system entries ship with the game system file.
    if (owner!.kind !== 'gameSystem') {
      if (l.type === 'selectionEntryGroup') sharedGroups.push(target as SelectionEntryGroup);
      else sharedEntries.push(target as SelectionEntry);
    }
    visit(target);
  };

  // Root entries: the army's own plus those of catalogues it imports root entries from.
  const rootEntries: SelectionEntry[] = [];
  const rootLinks: EntryLink[] = [];
  const imported = new Set<string>();
  const addRoots = (file: BsFile) => {
    if (imported.has(file.id) || skip(file)) return;
    imported.add(file.id);
    rootEntries.push(...file.selectionEntries);
    rootLinks.push(...file.entryLinks);
    for (const link of file.catalogueLinks) {
      const target = ds.catalogue(link.targetId);
      if (link.importRootEntries && target) addRoots(target);
    }
  };
  addRoots(army);
  rootEntries.forEach(visit);
  rootLinks.forEach(visitLink);
  // Game system root entries are offered in every force; their links resolve from the army too.
  ds.gameSystem.selectionEntries.forEach(visit);
  ds.gameSystem.entryLinks.forEach(visitLink);

  // Category names for messages, from every file the army can see.
  const categories = new Map<string, CategoryEntry>();
  for (const idx of ds.scope(catalogueId)) {
    if (idx.file.kind === 'gameSystem' || skip(idx.file)) continue;
    for (const c of idx.file.categoryEntries) if (!categories.has(c.id)) categories.set(c.id, c);
  }

  const bundle: Catalogue = {
    ...army,
    library: false,
    costTypes: [],
    profileTypes: [],
    publications: [],
    categoryEntries: [...categories.values()],
    selectionEntries: rootEntries,
    entryLinks: rootLinks,
    sharedSelectionEntries: sharedEntries,
    sharedSelectionEntryGroups: sharedGroups,
    sharedProfiles: [],
    sharedRules: [],
    sharedInfoGroups: [],
    rules: [],
    infoLinks: [],
    catalogueLinks: [],
  };
  return stripForEngine(bundle);
}
