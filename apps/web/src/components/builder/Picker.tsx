'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { useMemo, useState, type ReactNode } from 'react';

export interface PickerItem {
  id: string;
  name: string;
  group: string;
  points?: number;
  blocked?: string;
  /** Tags shown after the name (e.g. "Wizard 2"). */
  badges?: ReactNode;
  /** Extra controls on the row (e.g. a warscroll preview button). */
  extra?: ReactNode;
}

/** A searchable, grouped list in a dialog: "add a unit", "add a Regiment of Renown". */
export function Picker({
  open,
  onOpenChange,
  title,
  description,
  items,
  onPick,
  empty = 'Nothing can be added here right now.',
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  items: PickerItem[];
  onPick: (id: string) => void;
  empty?: string;
}) {
  const [query, setQuery] = useState('');
  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const out = new Map<string, PickerItem[]>();
    for (const i of items) {
      if (q && !i.name.toLowerCase().includes(q)) continue;
      out.set(i.group, [...(out.get(i.group) ?? []), i]);
    }
    return [...out];
  }, [items, query]);

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) setQuery('');
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50" />
        <Dialog.Content className="fixed inset-x-0 bottom-0 top-12 z-50 mx-auto flex max-w-xl flex-col overflow-hidden rounded-t-xl border border-border bg-surface shadow-xl sm:inset-x-4 sm:bottom-auto sm:top-[10vh] sm:max-h-[80vh] sm:rounded-xl">
          <div className="border-b border-border p-4">
            <div className="flex items-center justify-between gap-2">
              <Dialog.Title className="font-display text-xl font-bold">{title}</Dialog.Title>
              <Dialog.Close className="rounded px-2 py-1 text-muted hover:bg-surface-2">
                Close
              </Dialog.Close>
            </div>
            {description ? (
              <Dialog.Description className="text-sm text-muted">{description}</Dialog.Description>
            ) : (
              <Dialog.Description className="sr-only">Pick an entry to add</Dialog.Description>
            )}
            {items.length > 8 && (
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search"
                className="mt-3 w-full rounded-md border border-border bg-bg px-3 py-2 text-sm"
              />
            )}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-2">
            {!groups.length && <p className="p-4 text-center text-sm text-muted">{empty}</p>}
            {groups.map(([group, list]) => (
              <div key={group} className="mb-2">
                {group && (
                  <div className="px-2 pb-1 pt-2 text-xs font-semibold uppercase tracking-wide text-muted">
                    {group}
                  </div>
                )}
                <ul>
                  {list.map((i) => (
                    <li key={i.id} className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={!!i.blocked}
                        onClick={() => {
                          onPick(i.id);
                          onOpenChange(false);
                          setQuery('');
                        }}
                        className="flex min-w-0 flex-1 items-center justify-between gap-3 rounded-md px-2 py-2 text-left hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent"
                      >
                        <span className="min-w-0">
                          <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1 font-medium leading-tight">
                            {i.name}
                            {i.badges}
                          </span>
                          {i.blocked && (
                            <span className="block text-xs text-muted">{i.blocked}</span>
                          )}
                        </span>
                        {i.points !== undefined && (
                          <span className="shrink-0 text-sm tabular-nums text-muted">
                            {i.points} pts
                          </span>
                        )}
                      </button>
                      {i.extra}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
