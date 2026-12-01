import type { Metadata } from 'next';
import Link from 'next/link';
import { MyLists } from '@/components/builder/MyLists';

export const metadata: Metadata = { title: 'My lists' };

export default function ListsPage() {
  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold">My lists</h1>
          <p className="mt-1 text-muted">Saved on this device. Lists are checked as you build.</p>
        </div>
        <div className="flex gap-2">
          <Link
            href="/lists/import"
            className="rounded-md border border-border px-4 py-2 font-semibold hover:bg-surface-2"
          >
            Import
          </Link>
          <Link
            href="/lists/new"
            className="rounded-md bg-accent px-4 py-2 font-semibold text-accent-contrast"
          >
            New list
          </Link>
        </div>
      </div>
      <MyLists />
    </div>
  );
}
