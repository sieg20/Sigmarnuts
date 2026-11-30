import { getRosterFileNames, readGeneratedFile } from '@/lib/data';

export const dynamic = 'force-static';
export const dynamicParams = false;

export function generateStaticParams() {
  return getRosterFileNames().map((file) => ({ file }));
}

/** List builder engine data: the game system, one bundle per army, and index.json. */
export async function GET(_req: Request, ctx: RouteContext<'/data/roster/[file]'>) {
  const { file } = await ctx.params;
  return new Response(readGeneratedFile(`roster/${file}`), {
    headers: { 'content-type': 'application/json' },
  });
}
