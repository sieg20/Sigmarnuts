import type { Metadata } from 'next';
import { Suspense } from 'react';
import { GameScreen } from '@/components/play/GameScreen';
import { getBuilderContext } from '@/lib/data';

export const metadata: Metadata = { title: 'Game' };

/** One static page for every game: the game id is in the query string (`?id=`). */
export default function GamePage() {
  return (
    <Suspense fallback={<p className="text-muted">Loading game…</p>}>
      <GameScreen ctx={getBuilderContext()} />
    </Suspense>
  );
}
