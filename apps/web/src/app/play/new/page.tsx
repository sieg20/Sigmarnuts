import type { Metadata } from 'next';
import { Suspense } from 'react';
import { NewGame } from '@/components/play/NewGame';
import { getBuilderContext } from '@/lib/data';

export const metadata: Metadata = { title: 'New game' };

/** The list can be preselected with `?list=<list id>`. */
export default function NewGamePage() {
  return (
    <Suspense fallback={<p className="text-muted">Loading…</p>}>
      <NewGame ctx={getBuilderContext()} />
    </Suspense>
  );
}
