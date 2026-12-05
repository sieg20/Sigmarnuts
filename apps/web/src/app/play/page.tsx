import type { Metadata } from 'next';
import Link from 'next/link';
import { PlayHome } from '@/components/play/PlayHome';

export const metadata: Metadata = { title: 'Play' };

export default function PlayPage() {
  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold">Play</h1>
          <p className="mt-1 text-muted">
            Your army's abilities phase by phase, with rounds, command points and score.
          </p>
        </div>
        <Link
          href="/play/new"
          className="rounded-md bg-accent px-4 py-2 font-semibold text-accent-contrast"
        >
          New game
        </Link>
      </div>
      <PlayHome />
    </div>
  );
}
