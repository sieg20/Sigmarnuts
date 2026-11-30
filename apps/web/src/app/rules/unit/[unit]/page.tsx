import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Warscroll } from '@/components/Warscroll';
import { getCore, getManifest } from '@/lib/data';

type Params = { unit: string };

/** Warscrolls that belong to no army: universal manifestations and Regiment-of-Renown-only units. */
function coreUnits() {
  const core = getCore();
  return [...core.manifestations, ...core.units];
}

export function generateStaticParams(): Params[] {
  return coreUnits().map((u) => ({ unit: u.slug }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const slug = (await params).unit;
  return { title: coreUnits().find((u) => u.slug === slug)?.name ?? 'Not found' };
}

export default async function CoreUnitPage({ params }: { params: Promise<Params> }) {
  const slug = (await params).unit;
  const unit = coreUnits().find((u) => u.slug === slug);
  if (!unit) notFound();
  const isManifestation = unit.role === 'MANIFESTATION';
  return (
    <Warscroll
      unit={unit}
      crumbs={[
        { href: '/rules', label: 'Rules' },
        isManifestation
          ? { href: '/rules#manifestations', label: 'Universal Manifestations' }
          : { href: '/rules/regiments-of-renown', label: 'Regiments of Renown' },
      ]}
      dataCommit={getManifest().dataCommit}
    />
  );
}
