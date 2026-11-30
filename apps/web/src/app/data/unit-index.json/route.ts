import { getUnitIndex } from '@/lib/data';

export const dynamic = 'force-static';

/** Warscroll entry id -> army slug, so the builder can preview units from any army. */
export function GET() {
  return Response.json(getUnitIndex());
}
