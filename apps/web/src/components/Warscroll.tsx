import Link from 'next/link';
import type { Unit } from '@aos/aos-data/schema';
import { AbilityGrid } from './AbilityCard';
import { Badge } from './Badge';
import { RichText } from './RichText';
import { Term } from './Term';
import { WeaponTable } from './WeaponTable';
import { formatRegimentOption, titleCase } from '@/lib/format';

export interface Crumb {
  href: string;
  label: string;
}

function Stat({ label, value, hint }: { label: string; value?: string; hint?: string }) {
  if (!value) return null;
  return (
    <div className="flex flex-col items-center gap-1">
      <span className="text-[11px] font-semibold uppercase tracking-wide text-muted">{label}</span>
      <span
        title={hint}
        className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-accent bg-surface font-display text-xl font-bold"
      >
        {value}
      </span>
    </div>
  );
}

/** Full warscroll: header with stats, weapons, abilities and a details sidebar. */
export function Warscroll({
  unit,
  crumbs,
  alsoIn = [],
  dataCommit,
}: {
  unit: Unit;
  crumbs: Crumb[];
  alsoIn?: Crumb[];
  dataCommit: string;
}) {
  const ranged = unit.weapons.filter((w) => w.type === 'ranged');
  const melee = unit.weapons.filter((w) => w.type === 'melee');
  const heroOptions = unit.regimentOptions.filter((o) => o.slot === 'hero');
  const otherOptions = unit.regimentOptions.filter((o) => o.slot === 'option');

  return (
    <div>
      <div className="text-sm text-muted">
        {crumbs.map((c, i) => (
          <span key={c.href}>
            {i > 0 && ' / '}
            <Link href={c.href} className="hover:text-text">
              {c.label}
            </Link>
          </span>
        ))}
      </div>

      <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl font-bold leading-tight">{unit.title}</h1>
          {unit.subtitle && <p className="font-display text-xl text-muted">{unit.subtitle}</p>}
          <div className="mt-2 flex flex-wrap gap-1.5">
            {unit.points !== undefined && <Badge variant="points">{unit.points} pts</Badge>}
            <Badge>{titleCase(unit.role)}</Badge>
            {unit.legends && <Badge>Legends</Badge>}
            {unit.conditional && <Badge title="Only available in some battle packs">Variant</Badge>}
            {unit.unique && <Badge>Unique</Badge>}
          </div>
        </div>
        <div className="flex gap-3">
          <Stat label="Move" value={unit.stats.move} />
          <Stat label="Health" value={unit.stats.health} />
          <Stat label="Save" value={unit.stats.save} />
          {unit.stats.control && <Stat label="Control" value={unit.stats.control} />}
          {unit.stats.banishment && <Stat label="Banish" value={unit.stats.banishment} />}
          {unit.ward && <Stat label="Ward" value={unit.ward} />}
        </div>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_18rem]">
        <div className="min-w-0 space-y-4">
          <WeaponTable title="Ranged Weapons" weapons={ranged} />
          <WeaponTable title="Melee Weapons" weapons={melee} />
          {unit.abilities.length > 0 && (
            <div>
              <h2 className="mb-3 mt-6 font-display text-2xl font-bold">Abilities</h2>
              <AbilityGrid abilities={unit.abilities} />
            </div>
          )}
          {unit.notes.length > 0 && (
            <div>
              <h2 className="mb-3 mt-6 font-display text-2xl font-bold">Notes</h2>
              <div className="space-y-2 text-sm">
                {unit.notes.map((n) => (
                  <div key={n.name} className="rounded-lg border border-border bg-surface p-3">
                    <div className="font-semibold">{n.name}</div>
                    <RichText text={n.text} />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <aside className="space-y-4 text-sm">
          <div className="rounded-xl border border-border bg-surface p-4">
            <h2 className="mb-2 font-display text-lg font-bold">Unit Details</h2>
            <dl className="space-y-1.5">
              <div className="flex justify-between gap-2">
                <dt className="text-muted">Unit size</dt>
                <dd>{unit.unitSize}</dd>
              </div>
              {unit.models.map((m) => (
                <div key={m.name} className="flex justify-between gap-2">
                  <dt className="text-muted">
                    {m.name}
                    {m.min !== m.max ? ` (${m.min}-${m.max})` : m.min > 1 ? ` ×${m.min}` : ''}
                  </dt>
                  <dd>{m.baseSize ?? '-'}</dd>
                </div>
              ))}
              {unit.publication && (
                <div className="flex justify-between gap-2">
                  <dt className="text-muted">Source</dt>
                  <dd className="text-right">{unit.publication}</dd>
                </div>
              )}
            </dl>
          </div>

          {unit.regimentOptions.length > 0 && (
            <div className="rounded-xl border border-border bg-surface p-4">
              <h2 className="mb-2 font-display text-lg font-bold">Regiment Options</h2>
              <ul className="space-y-1">
                {[...heroOptions, ...otherOptions].map((o) => (
                  <li key={o.name}>
                    {formatRegimentOption(o)}
                    {o.slot === 'hero' && <span className="text-muted"> (hero)</span>}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="rounded-xl border border-border bg-surface p-4">
            <h2 className="mb-2 font-display text-lg font-bold">Keywords</h2>
            <div className="flex flex-wrap gap-x-3 gap-y-1">
              {unit.keywords.map((k) => (
                <Term key={k} term={k} className="keyword">
                  {titleCase(k)}
                </Term>
              ))}
            </div>
          </div>

          {alsoIn.length > 0 && (
            <div className="rounded-xl border border-border bg-surface p-4">
              <h2 className="mb-2 font-display text-lg font-bold">Also In</h2>
              <ul className="space-y-1">
                {alsoIn.map((a) => (
                  <li key={a.href}>
                    <Link href={a.href} className="text-link hover:underline">
                      {a.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p className="text-xs text-muted">Data: {dataCommit}</p>
        </aside>
      </div>
    </div>
  );
}
