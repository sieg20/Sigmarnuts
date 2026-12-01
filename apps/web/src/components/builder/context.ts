'use client';

import type { Catalog, Evaluator, Roster } from '@aos/roster';
import { createContext, useContext } from 'react';
import type { Detail } from '@/lib/builder/details';
import type { CasterLevel } from '@/lib/builder/types';

/** Options to show in the details sheet. */
export interface DetailsTarget {
  title: string;
  /** Entries to describe, in order. */
  entryIds: string[];
  /** The selection they're picked in; without it the sheet only describes them. */
  nodeId?: string;
}

export interface EditorApi {
  cat: Catalog;
  ev: Evaluator;
  /** Apply an edit (one undo step). */
  edit: (fn: (r: Roster) => Roster) => void;
  /** Show a unit's warscroll. */
  preview: (entryId: string, name: string) => void;
  /** Whether a warscroll exists for an entry. */
  hasWarscroll: (entryId: string) => boolean;
  /** A warscroll's wizard / priest level (undefined for non-casters or before loading). */
  casterLevel: (entryId: string) => CasterLevel | undefined;
  /** What an option does (formation, lore, enhancement, tactic card...), once loaded. */
  details: (entryId: string) => Detail | undefined;
  /** Open the details sheet. */
  showDetails: (target: DetailsTarget) => void;
}

export const EditorContext = createContext<EditorApi | null>(null);

export function useEditor(): EditorApi {
  const api = useContext(EditorContext);
  if (!api) throw new Error('useEditor outside the list editor');
  return api;
}
