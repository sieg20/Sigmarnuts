import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="py-20 text-center">
      <h1 className="font-display text-4xl font-bold">Not found</h1>
      <p className="mt-2 text-muted">That page doesn't exist, or the data has changed.</p>
      <Link href="/" className="mt-6 inline-block text-link underline">
        Back to factions
      </Link>
    </div>
  );
}
