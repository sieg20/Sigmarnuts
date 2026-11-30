import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Warscroll } from '@/components/Warscroll';
import { getAllArmies, getManifest, getUnit } from '@/lib/data';

type Params = { army: string; unit: string };

export function generateStaticParams(): Params[] {
  return getAllArmies().flatMap((a) => a.units.map((u) => ({ army: a.slug, unit: u.slug })));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const p = await params;
  const found = getUnit(p.army, p.unit);
  return found
    ? { title: found.unit.name, description: `${found.unit.name} warscroll (${found.army.name}).` }
    : { title: 'Not found' };
}

export default async function UnitPage({ params }: { params: Promise<Params> }) {
  const p = await params;
  const found = getUnit(p.army, p.unit);
  if (!found) notFound();
  const { army, unit } = found;

  const alsoIn = getAllArmies()
    .filter((a) => a.slug !== army.slug)
    .flatMap((a) => {
      const u = a.units.find((x) => x.id === unit.id);
      return u ? [{ href: `/army/${a.slug}/unit/${u.slug}`, label: a.name }] : [];
    });

  return (
    <Warscroll
      unit={unit}
      crumbs={[
        { href: '/', label: 'Factions' },
        { href: `/army/${army.slug}`, label: army.name },
      ]}
      alsoIn={alsoIn}
      dataCommit={getManifest().dataCommit}
    />
  );
}
