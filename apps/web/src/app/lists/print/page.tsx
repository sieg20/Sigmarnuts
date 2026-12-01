import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ListPrint } from '@/components/builder/ListPrint';
import { getBuilderContext } from '@/lib/data';

export const metadata: Metadata = { title: 'Print list' };

/** One static page for every list: the list id is in the query string (`?id=`). */
export default function PrintListPage() {
  return (
    <Suspense fallback={<p className="text-muted">Loading list…</p>}>
      <ListPrint ctx={getBuilderContext()} />
    </Suspense>
  );
}
