import { readGeneratedFile } from '@/lib/data';

export const dynamic = 'force-static';

/**
 * Game-wide rules (battle tactic cards, universal manifestation lores, Regiments of Renown), so the
 * list builder can show what an option does before you pick it.
 */
export function GET() {
  return new Response(readGeneratedFile('core.json'), {
    headers: { 'content-type': 'application/json' },
  });
}
