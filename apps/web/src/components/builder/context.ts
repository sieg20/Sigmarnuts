'use client';

import type { Catalog, Evaluator, Roster } from '@aos/roster';
import { createContext, useContext } from 'react';

export interface EditorApi {
  cat: Catalog;
  ev: Evaluator;
  /** Apply an edit (one undo step). */
  edit: (fn: (r: Roster) => Roster) => void;
  /** Show a unit's warscroll. */
  preview: (entryId: string, name: string) => void;
  /** Whether a warscroll exists for an entry. */
  hasWarscroll: (entryId: string) => boolean;
}

export const EditorContext = createContext<EditorApi | null>(null);

export function useEditor(): EditorApi {
  const api = useContext(EditorContext);
  if (!api) throw new Error('useEditor outside the list editor');
  return api;
}
