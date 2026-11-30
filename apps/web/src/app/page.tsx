import Link from 'next/link';
import { Badge } from '@/components/Badge';
import { getFactionTree } from '@/lib/data';

const GA_TONE: Record<string, string> = {
  Order: 'text-[var(--tone-blue)]',
  Chaos: 'text-[var(--tone-red)]',
  Death: 'text-[var(--tone-purple)]',
  Destruction: 'text-[var(--tone-green)]',
};

export default function HomePage() {
  const tree = getFactionTree();
  return (
    <div>
      <h1 className="font-display text-3xl font-bold">Factions</h1>
      <p className="mt-1 text-muted">
        Pick a faction to browse its warscrolls, rules, enhancements and Armies of Renown. Press{' '}
        <kbd className="rounded border border-border bg-surface-2 px-1.5 py-0.5 text-xs">
          Ctrl K
        </kbd>{' '}
        to search everything.
      </p>

      <div className="mt-8 grid gap-8 md:grid-cols-2">
        {tree.map(({ grandAlliance, factions }) => (
          <section key={grandAlliance}>
            <h2
              className={`mb-3 font-display text-sm font-bold uppercase tracking-[0.2em] ${GA_TONE[grandAlliance]}`}
            >
              {grandAlliance}
            </h2>
            <ul className="overflow-hidden rounded-xl border border-border bg-surface">
              {factions.map((f) => (
                <li key={f.slug} className="border-b border-border last:border-b-0">
                  <Link
                    href={`/army/${f.slug}`}
                    className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-surface-2"
                  >
                    <span className="font-medium">
                      {f.name}
                      {f.legends && <Badge className="ml-2">Legends</Badge>}
                    </span>
                    <span className="shrink-0 text-xs text-muted">
                      {f.unitCount} units
                      {f.armiesOfRenown.length > 0 && ` · ${f.armiesOfRenown.length} AoR`}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
