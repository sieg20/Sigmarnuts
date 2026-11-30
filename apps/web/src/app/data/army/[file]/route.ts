import { getManifest, readGeneratedFile } from '@/lib/data';

export const dynamic = 'force-static';
export const dynamicParams = false;

export function generateStaticParams() {
  return getManifest().armies.map((a) => ({ file: `${a.slug}.json` }));
}

/** An army's display data (warscrolls), for the list builder's warscroll preview. */
export async function GET(_req: Request, ctx: RouteContext<'/data/army/[file]'>) {
  const { file } = await ctx.params;
  return new Response(readGeneratedFile(`armies/${file}`), {
    headers: { 'content-type': 'application/json' },
  });
}
