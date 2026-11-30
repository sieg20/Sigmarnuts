import Link from 'next/link';
import type { Unit } from '@aos/aos-data/schema';
import { Badge } from './Badge';

/** Compact link to a warscroll for faction lists. */
export function UnitTile({ unit, href }: { unit: Unit; href: string }) {
  return (
    <Link
      href={href}
      className="group flex items-start justify-between gap-3 rounded-lg border border-border bg-surface px-3 py-2.5 hover:border-accent"
    >
      <span className="min-w-0">
        <span className="block font-medium leading-tight group-hover:text-link">{unit.title}</span>
        {unit.subtitle && <span className="block text-xs text-muted">{unit.subtitle}</span>}
        <span className="mt-1 flex flex-wrap gap-1">
          {unit.legends && <Badge>Legends</Badge>}
          {unit.conditional && <Badge title="Only available in some battle packs">Variant</Badge>}
          {unit.wizard && <Badge>Wizard {unit.wizard}</Badge>}
          {unit.priest && <Badge>Priest {unit.priest}</Badge>}
        </span>
      </span>
      {unit.points !== undefined && (
        <span className="shrink-0 text-sm font-semibold tabular-nums text-muted">
          {unit.points}
        </span>
      )}
    </Link>
  );
}
