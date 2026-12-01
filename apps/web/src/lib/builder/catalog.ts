/**
 * Browser-side loading of the list builder engine data (`/data/roster/*.json`, built by
 * packages/aos-data). One Catalog per army: the game system, the army's bundle and the
 * Regiments of Renown bundle.
 */
import { Dataset, hydrateFile, type Catalogue, type GameSystem } from '@aos/bsdata';
import { Catalog } from '@aos/roster';
import { withBase } from '../base-path';
import type { BuilderContext } from './types';

const files = new Map<string, Promise<unknown>>();

function fetchFile(name: string, version: string): Promise<unknown> {
  let p = files.get(name);
  if (!p) {
    p = fetch(withBase(`/data/roster/${name}.json?v=${encodeURIComponent(version)}`)).then((r) => {
      if (!r.ok) throw new Error(`Couldn't load army data (${r.status})`);
      return r.json();
    });
    p.catch(() => files.delete(name));
    files.set(name, p);
  }
  return p;
}

const catalogs = new Map<string, Promise<Catalog>>();

/** The engine catalog for an army (cached; each file is fetched once per page load). */
export function loadCatalog(ctx: BuilderContext, catalogueId: string): Promise<Catalog> {
  const { index, dataVersion } = ctx;
  let p = catalogs.get(catalogueId);
  if (!p) {
    p = (async () => {
      const names = [catalogueId];
      if (index.regimentsOfRenownId && index.regimentsOfRenownId !== catalogueId)
        names.push(index.regimentsOfRenownId);
      // Files are hydrated in place, so each catalog gets its own copy.
      const [gs, ...cats] = await Promise.all(
        ['gamesystem', ...names].map((n) =>
          fetchFile(n, dataVersion).then((x) => structuredClone(x)),
        ),
      );
      return new Catalog(
        new Dataset(
          hydrateFile<GameSystem>(gs),
          cats.map((c) => hydrateFile<Catalogue>(c)),
        ),
      );
    })();
    p.catch(() => catalogs.delete(catalogueId));
    catalogs.set(catalogueId, p);
  }
  return p;
}
