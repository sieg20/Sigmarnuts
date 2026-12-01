'use client';

import type { Army, Unit } from '@aos/aos-data/schema';
import * as Dialog from '@radix-ui/react-dialog';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AbilityGrid } from '@/components/AbilityCard';
import { Badge } from '@/components/Badge';
import { Term } from '@/components/Term';
import { WeaponTable } from '@/components/WeaponTable';
import { withBase } from '@/lib/base-path';
import { titleCase } from '@/lib/format';

let unitIndex: Promise<Record<string, string>> | null = null;
const armies = new Map<string, Promise<Army>>();

/** Warscroll entry id -> army slug (fetched once). */
export function loadUnitIndex(): Promise<Record<string, string>> {
  unitIndex ??= fetch(withBase('/data/unit-index.json')).then((r) => r.json());
  unitIndex.catch(() => (unitIndex = null));
  return unitIndex;
}

function loadArmy(slug: string): Promise<Army> {
  let p = armies.get(slug);
  if (!p) {
    p = fetch(withBase(`/data/army/${slug}.json`)).then((r) => r.json());
    p.catch(() => armies.delete(slug));
    armies.set(slug, p);
  }
  return p;
}

function Stat({ label, value }: { label: string; value?: string }) {
  if (!value) return null;
  return (
    <div className="flex flex-col items-center gap-0.5">
      <span className="text-[10px] font-semibold uppercase tracking-wide text-muted">{label}</span>
      <span className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-accent font-display text-lg font-bold">
        {value}
      </span>
    </div>
  );
}

/** A unit's warscroll in a side sheet, so you can read it without leaving the list. */
export function WarscrollPreview({
  target,
  onClose,
}: {
  target: { entryId: string; name: string } | null;
  onClose: () => void;
}) {
  const [state, setState] = useState<
    { status: 'loading' } | { status: 'missing' } | { status: 'ok'; unit: Unit; slug: string }
  >({ status: 'loading' });

  useEffect(() => {
    if (!target) return;
    let live = true;
    setState({ status: 'loading' });
    loadUnitIndex()
      .then(async (idx) => {
        const slug = idx[target.entryId];
        if (!slug) return { status: 'missing' as const };
        const unit = (await loadArmy(slug)).units.find((u) => u.id === target.entryId);
        return unit ? { status: 'ok' as const, unit, slug } : { status: 'missing' as const };
      })
      .catch(() => ({ status: 'missing' as const }))
      .then((s) => live && setState(s));
    return () => {
      live = false;
    };
  }, [target]);

  return (
    <Dialog.Root open={!!target} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
        <Dialog.Content className="fixed inset-y-0 right-0 z-50 flex w-full max-w-2xl flex-col border-l border-border bg-bg shadow-xl">
          <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
            <Dialog.Title className="font-display text-xl font-bold">{target?.name}</Dialog.Title>
            <Dialog.Description className="sr-only">Warscroll</Dialog.Description>
            <Dialog.Close className="rounded px-2 py-1 text-muted hover:bg-surface-2">
              Close
            </Dialog.Close>
          </div>
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
            {state.status === 'loading' && <p className="text-muted">Loading…</p>}
            {state.status === 'missing' && (
              <p className="text-muted">No warscroll found for this entry.</p>
            )}
            {state.status === 'ok' && <Body unit={state.unit} slug={state.slug} />}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Body({ unit, slug }: { unit: Unit; slug: string }) {
  const ranged = unit.weapons.filter((w) => w.type === 'ranged');
  const melee = unit.weapons.filter((w) => w.type === 'melee');
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          {unit.subtitle && <p className="font-display text-lg text-muted">{unit.subtitle}</p>}
          <div className="flex flex-wrap gap-1.5">
            {unit.points !== undefined && <Badge variant="points">{unit.points} pts</Badge>}
            <Badge>{titleCase(unit.role)}</Badge>
            <Badge>{unit.unitSize}</Badge>
          </div>
        </div>
        <div className="flex gap-2">
          <Stat label="Move" value={unit.stats.move} />
          <Stat label="Health" value={unit.stats.health} />
          <Stat label="Save" value={unit.stats.save} />
          {unit.stats.control && <Stat label="Control" value={unit.stats.control} />}
          {unit.ward && <Stat label="Ward" value={unit.ward} />}
        </div>
      </div>
      <WeaponTable title="Ranged Weapons" weapons={ranged} />
      <WeaponTable title="Melee Weapons" weapons={melee} />
      {unit.abilities.length > 0 && <AbilityGrid abilities={unit.abilities} />}
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-sm">
        {unit.keywords.map((k) => (
          <Term key={k} term={k} className="keyword">
            {titleCase(k)}
          </Term>
        ))}
      </div>
      <Link href={`/army/${slug}/unit/${unit.slug}`} className="text-sm text-link hover:underline">
        Open the full warscroll
      </Link>
    </>
  );
}
