import type { Dataset } from '@aos/bsdata';
import { SCHEMA_VERSION, type Army, type Core, type Manifest } from '../schema.ts';
import { cleanName, slugify } from '../text.ts';
import { extractArmy, type ExtractContext } from './armies.ts';
import { extractCore } from './core.ts';

/** Catalogues that are not armies a player picks (shared content). */
const NON_ARMY = [/Regiments of Renown/i];

/** Every playable army: base factions first, then Armies of Renown ("Faction - Name"). */
export function extractAll(
  ds: Dataset,
  meta: { dataRepo: string; dataCommit: string },
): { armies: Army[]; core: Core; manifest: Manifest } {
  const ctx: ExtractContext = { ds, warnings: [] };
  const playable = ds.catalogues
    .filter((c) => !c.library && !NON_ARMY.some((re) => re.test(c.name)))
    .sort((a, b) => a.name.localeCompare(b.name));

  const armies: Army[] = [];
  for (const cat of playable) {
    const name = cleanName(cat.name);
    const dash = name.indexOf(' - ');
    const parent = dash > 0 ? slugify(name.slice(0, dash)) : undefined;
    armies.push(extractArmy(ctx, cat, parent));
  }

  // Armies of Renown inherit the grand alliance of their parent when they have no units of their own.
  const bySlug = new Map(armies.map((a) => [a.slug, a]));
  for (const a of armies) {
    if (!a.grandAlliance && a.parent) a.grandAlliance = bySlug.get(a.parent)?.grandAlliance;
    if (a.parent && !bySlug.has(a.parent)) {
      ctx.warnings.push(`${a.name}: parent faction "${a.parent}" not found`);
    }
  }

  const core = extractCore(ctx, armies);

  const manifest: Manifest = {
    schemaVersion: SCHEMA_VERSION,
    dataRepo: meta.dataRepo,
    dataCommit: meta.dataCommit,
    gameSystemRevision: ds.gameSystem.revision,
    generatedAt: new Date().toISOString(),
    armies: armies.map((a) => ({
      id: a.id,
      slug: a.slug,
      name: a.name,
      kind: a.kind,
      parent: a.parent,
      grandAlliance: a.grandAlliance,
      legends: a.legends,
      unitCount: a.units.length,
    })),
    warnings: ctx.warnings,
  };
  return { armies, core, manifest };
}
