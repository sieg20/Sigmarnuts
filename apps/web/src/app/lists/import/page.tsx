import type { Metadata } from 'next';
import { ImportList } from '@/components/builder/ImportList';
import { getBuilderContext } from '@/lib/data';

export const metadata: Metadata = { title: 'Import a list' };

/** Paste a list as text, or open a share link (the list is in the `#` part of the URL). */
export default function ImportListPage() {
  return (
    <div>
      <h1 className="mb-4 font-display text-3xl font-bold">Import a list</h1>
      <ImportList ctx={getBuilderContext()} />
    </div>
  );
}
