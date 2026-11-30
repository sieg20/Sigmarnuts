import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ListEditor } from '@/components/builder/ListEditor';
import { getBuilderContext } from '@/lib/data';

export const metadata: Metadata = { title: 'Edit list' };

/** One static page for every list: the list id is in the query string (`?id=`). */
export default function EditListPage() {
  return (
    <Suspense fallback={<p className="text-muted">Loading list…</p>}>
      <ListEditor ctx={getBuilderContext()} />
    </Suspense>
  );
}
