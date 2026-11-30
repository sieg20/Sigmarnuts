import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Option } from '@aos/aos-data/schema';
import { AbilityGrid } from '@/components/AbilityCard';
import { Badge } from '@/components/Badge';
import { OptionCard } from '@/components/OptionCard';
import { UnitTile } from '@/components/UnitTile';
import { getArmy, getManifest } from '@/lib/data';
import { groupByRole, titleCase } from '@/lib/format';

type Params = { army: string };

export function generateStaticParams(): Params[] {
  return getManifest().armies.map((a) => ({ army: a.slug }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const army = getArmy((await params).army);
  return { title: army?.name ?? 'Not found' };
}

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-20">
      <h2 className="mb-3 mt-10 border-b border-border pb-2 font-display text-2xl font-bold">
        {title}
      </h2>
      {children}
    </section>
  );
}

function OptionList({ options }: { options: Option[] }) {
  return (
    <div className="space-y-3">
      {options.map((o) => (
        <OptionCard key={o.id} option={o} />
      ))}
    </div>
  );
}

export default async function ArmyPage({ params }: { params: Promise<Params> }) {
  const { army: slug } = await params;
  const army = getArmy(slug);
  if (!army) notFound();

  const manifest = getManifest();
  const parent = army.parent ? manifest.armies.find((a) => a.slug === army.parent) : undefined;
  const armiesOfRenown = manifest.armies.filter((a) => a.parent === army.slug);
  const lores = [
    { title: 'Spell Lores', items: army.spellLores },
    { title: 'Prayer Lores', items: army.prayerLores },
    { title: 'Manifestation Lores', items: army.manifestationLores },
  ].filter((l) => l.items.length);

  const nav = [
    ['warscrolls', 'Warscrolls'],
    army.battleTraits.length && ['battle-traits', 'Battle Traits'],
    army.formations.length && ['formations', 'Formations'],
    army.enhancements.length && ['enhancements', 'Enhancements'],
    lores.length && ['lores', 'Lores'],
  ].filter(Boolean) as [string, string][];

  return (
    <div>
      <div className="text-sm text-muted">
        <Link href="/" className="hover:text-text">
          Factions
        </Link>
        {parent && (
          <>
            {' / '}
            <Link href={`/army/${parent.slug}`} className="hover:text-text">
              {parent.name}
            </Link>
          </>
        )}
      </div>
      <h1 className="mt-1 font-display text-4xl font-bold">
        {army.parent && parent ? army.name.replace(`${parent.name} - `, '') : army.name}
      </h1>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted">
        {army.grandAlliance && <span>{army.grandAlliance}</span>}
        <span>·</span>
        <span>
          {army.kind === 'armyOfRenown' ? `Army of Renown of ${parent?.name}` : 'Faction'}
        </span>
        <span>·</span>
        <span>{army.units.length} warscrolls</span>
        {army.legends && <Badge>Legends</Badge>}
      </div>

      {armiesOfRenown.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2">
          <span className="py-1 text-sm text-muted">Armies of Renown:</span>
          {armiesOfRenown.map((a) => (
            <Link
              key={a.slug}
              href={`/army/${a.slug}`}
              className="rounded-full border border-border bg-surface px-3 py-1 text-sm hover:border-accent"
            >
              {a.name.replace(`${army.name} - `, '')}
              {a.legends && ' (Legends)'}
            </Link>
          ))}
        </div>
      )}

      <nav className="sticky top-14 z-30 -mx-4 mt-6 flex gap-1 overflow-x-auto border-b border-border bg-bg/90 px-4 py-2 text-sm backdrop-blur">
        {nav.map(([id, label]) => (
          <a
            key={id}
            href={`#${id}`}
            className="whitespace-nowrap rounded-md px-2.5 py-1 text-muted hover:bg-surface-2 hover:text-text"
          >
            {label}
          </a>
        ))}
      </nav>

      <Section id="warscrolls" title="Warscrolls">
        {groupByRole(army.units).map(([role, units]) => (
          <div key={role} className="mb-6">
            <h3 className="mb-2 text-xs font-bold uppercase tracking-[0.15em] text-muted">
              {titleCase(role)} ({units.length})
            </h3>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {units.map((u) => (
                <UnitTile key={u.slug} unit={u} href={`/army/${army.slug}/unit/${u.slug}`} />
              ))}
            </div>
          </div>
        ))}
      </Section>

      {army.battleTraits.length > 0 && (
        <Section id="battle-traits" title="Battle Traits">
          <AbilityGrid abilities={army.battleTraits} />
        </Section>
      )}

      {army.formations.length > 0 && (
        <Section id="formations" title="Battle Formations">
          <OptionList options={army.formations} />
        </Section>
      )}

      {army.enhancements.length > 0 && (
        <Section id="enhancements" title="Enhancements">
          {army.enhancements.map((table) => (
            <div key={table.name} className="mb-8">
              <h3 className="mb-3 font-display text-xl font-bold">{table.name}</h3>
              {table.groups.map((g) => (
                <div key={g.name} className="mb-5">
                  {g.name !== table.name && (
                    <h4 className="mb-2 text-xs font-bold uppercase tracking-[0.15em] text-muted">
                      {g.name}
                    </h4>
                  )}
                  <OptionList options={g.options} />
                </div>
              ))}
            </div>
          ))}
        </Section>
      )}

      {lores.length > 0 && (
        <Section id="lores" title="Lores">
          {lores.map((l) => (
            <div key={l.title} className="mb-6">
              <h3 className="mb-3 font-display text-xl font-bold">{l.title}</h3>
              <OptionList options={l.items} />
            </div>
          ))}
        </Section>
      )}
    </div>
  );
}
