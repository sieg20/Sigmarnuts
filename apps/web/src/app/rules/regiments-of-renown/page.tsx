import type { Metadata } from 'next';
import Link from 'next/link';
import { AbilityGrid } from '@/components/AbilityCard';
import { Badge } from '@/components/Badge';
import { getArmy, getCore } from '@/lib/data';

export const metadata: Metadata = { title: 'Regiments of Renown' };

function unitHref(id: string, armySlug: string | undefined): string | undefined {
  if (armySlug) {
    const u = getArmy(armySlug)?.units.find((x) => x.id === id);
    return u ? `/army/${armySlug}/unit/${u.slug}` : undefined;
  }
  const u = getCore().units.find((x) => x.id === id);
  return u ? `/rules/unit/${u.slug}` : undefined;
}

export default function RegimentsOfRenownPage() {
  const regiments = [...getCore().regimentsOfRenown].sort((a, b) => a.name.localeCompare(b.name));
  return (
    <div>
      <div className="text-sm text-muted">
        <Link href="/rules" className="hover:text-text">
          Rules
        </Link>
      </div>
      <h1 className="mt-1 font-display text-4xl font-bold">Regiments of Renown</h1>
      <p className="mt-1 text-muted">
        {regiments.length} regiments. Which armies may take each one is checked by the list builder
        (coming in Phase 2).
      </p>

      <div className="mt-6 space-y-6">
        {regiments.map((r) => (
          <section
            key={r.slug}
            id={r.slug}
            className="scroll-mt-20 rounded-xl border border-border bg-surface p-4"
          >
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-2xl font-bold">{r.name}</h2>
              {r.points !== undefined && <Badge variant="points">{r.points} pts</Badge>}
              {r.legends && <Badge>Legends</Badge>}
            </div>
            <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
              {r.units.map((u) => {
                const href = unitHref(u.id, u.army);
                return (
                  <li key={u.id}>
                    {u.count}×{' '}
                    {href ? (
                      <Link href={href} className="text-link hover:underline">
                        {u.name}
                      </Link>
                    ) : (
                      u.name
                    )}
                  </li>
                );
              })}
            </ul>
            {r.abilities.length > 0 && (
              <div className="mt-3">
                <AbilityGrid abilities={r.abilities} />
              </div>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
