'use client';

import * as Dialog from '@radix-ui/react-dialog';
import MiniSearch from 'minisearch';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { withBase } from '@/lib/base-path';
import type { SearchDoc } from '@/lib/search';

let indexPromise: Promise<MiniSearch<SearchDoc>> | null = null;

/** Load and index the static search data once per page load. */
function loadIndex(): Promise<MiniSearch<SearchDoc>> {
  indexPromise ??= fetch(withBase('/search-index.json'))
    .then((r) => r.json() as Promise<SearchDoc[]>)
    .then((docs) => {
      const ms = new MiniSearch<SearchDoc>({
        fields: ['n', 'k', 'x', 's'],
        storeFields: ['n', 't', 's', 'u'],
        searchOptions: {
          boost: { n: 4, k: 1.5, x: 1, s: 0.5 },
          prefix: true,
          fuzzy: 0.2,
          combineWith: 'AND',
        },
      });
      ms.addAll(docs);
      return ms;
    })
    .catch((e) => {
      indexPromise = null;
      throw e;
    });
  return indexPromise;
}

type Hit = Pick<SearchDoc, 'id' | 'n' | 't' | 's' | 'u'>;

export function SearchDialog() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState<MiniSearch<SearchDoc> | null>(null);
  const [error, setError] = useState(false);
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((o) => !o);
      } else if (
        e.key === '/' &&
        !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)
      ) {
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!open || index) return;
    loadIndex()
      .then(setIndex)
      .catch(() => setError(true));
  }, [open, index]);

  const results: Hit[] = useMemo(() => {
    if (!index || query.trim().length < 2) return [];
    return index.search(query).slice(0, 40) as unknown as Hit[];
  }, [index, query]);

  useEffect(() => setActive(0), [query]);

  const go = useCallback(
    (hit: Hit | undefined) => {
      if (!hit) return;
      setOpen(false);
      setQuery('');
      router.push(hit.u);
    },
    [router],
  );

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => Math.min(i + 1, results.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      go(results[active]);
    }
  };

  useEffect(() => {
    listRef.current
      ?.querySelector(`[data-index="${active}"]`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button
          type="button"
          className="flex items-center gap-2 rounded-md border border-border bg-surface px-2.5 py-1.5 text-sm text-muted hover:text-text"
        >
          <svg
            viewBox="0 0 24 24"
            width="16"
            height="16"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <span className="hidden sm:inline">Search</span>
          <kbd className="hidden rounded border border-border px-1 text-[10px] sm:inline">
            Ctrl K
          </kbd>
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50" />
        <Dialog.Content
          className="fixed left-1/2 top-[10vh] z-50 w-[min(40rem,calc(100vw-2rem))] -translate-x-1/2 overflow-hidden rounded-xl border border-border bg-surface shadow-2xl"
          onKeyDown={onKeyDown}
        >
          <Dialog.Title className="sr-only">Search</Dialog.Title>
          <Dialog.Description className="sr-only">
            Search warscrolls, factions, enhancements, lores and rules.
          </Dialog.Description>
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search units, abilities, keywords, enhancements, rules…"
            className="w-full border-b border-border bg-transparent px-4 py-3.5 text-base outline-none placeholder:text-muted"
            aria-label="Search"
          />
          <ul ref={listRef} className="max-h-[60vh] overflow-y-auto py-1" role="listbox">
            {error && (
              <li className="px-4 py-3 text-sm text-muted">Couldn't load the search index.</li>
            )}
            {!error && !index && <li className="px-4 py-3 text-sm text-muted">Loading…</li>}
            {index && query.trim().length >= 2 && results.length === 0 && (
              <li className="px-4 py-3 text-sm text-muted">No results.</li>
            )}
            {index && query.trim().length < 2 && (
              <li className="px-4 py-3 text-sm text-muted">
                Try “gardus”, “saintly assault”, “wizard stormcast” or “crit mortal”.
              </li>
            )}
            {results.map((r, i) => (
              <li key={r.id} role="option" aria-selected={i === active} data-index={i}>
                <button
                  type="button"
                  onMouseMove={() => setActive(i)}
                  onClick={() => go(r)}
                  className={`flex w-full items-baseline justify-between gap-3 px-4 py-2 text-left ${
                    i === active ? 'bg-surface-2' : ''
                  }`}
                >
                  <span className="min-w-0">
                    <span className="font-medium">{r.n}</span>
                    <span className="ml-2 truncate text-xs text-muted">{r.s}</span>
                  </span>
                  <span className="shrink-0 text-xs text-muted">{r.t}</span>
                </button>
              </li>
            ))}
          </ul>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
