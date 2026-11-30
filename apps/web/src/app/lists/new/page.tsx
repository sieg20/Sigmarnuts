import type { Metadata } from 'next';
import { NewList } from '@/components/builder/NewList';
import { getBuilderContext } from '@/lib/data';

export const metadata: Metadata = { title: 'New list' };

export default function NewListPage() {
  return (
    <div>
      <h1 className="mb-1 font-display text-3xl font-bold">New list</h1>
      <p className="mb-6 text-muted">Pick an army, a battle pack and a points limit.</p>
      <NewList ctx={getBuilderContext()} />
    </div>
  );
}
