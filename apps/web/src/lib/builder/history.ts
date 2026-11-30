'use client';

import { useCallback, useReducer } from 'react';

interface State<T> {
  past: T[];
  present: T;
  future: T[];
}

type Action<T> = { type: 'set'; value: T } | { type: 'undo' } | { type: 'redo' };

const LIMIT = 200;

function reducer<T>(s: State<T>, a: Action<T>): State<T> {
  switch (a.type) {
    case 'set':
      if (a.value === s.present) return s;
      return { past: [...s.past, s.present].slice(-LIMIT), present: a.value, future: [] };
    case 'undo': {
      const prev = s.past.at(-1);
      if (prev === undefined) return s;
      return { past: s.past.slice(0, -1), present: prev, future: [s.present, ...s.future] };
    }
    case 'redo': {
      const [next, ...rest] = s.future;
      if (next === undefined) return s;
      return { past: [...s.past, s.present], present: next, future: rest };
    }
  }
}

/** Undo/redo over immutable values (each edit returns a new roster, so snapshots are cheap). */
export function useHistory<T>(initial: T) {
  const [state, dispatch] = useReducer(reducer<T>, { past: [], present: initial, future: [] });
  return {
    value: state.present,
    set: useCallback((value: T) => dispatch({ type: 'set', value }), []),
    undo: useCallback(() => dispatch({ type: 'undo' }), []),
    redo: useCallback(() => dispatch({ type: 'redo' }), []),
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
  };
}
