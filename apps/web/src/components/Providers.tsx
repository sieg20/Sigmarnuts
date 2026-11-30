'use client';

import * as Tooltip from '@radix-ui/react-tooltip';
import { createContext, useContext, type ReactNode } from 'react';
import type { Glossary } from '@/lib/glossary';

const GlossaryContext = createContext<Glossary>({});
export const useGlossary = () => useContext(GlossaryContext);

export function Providers({ glossary, children }: { glossary: Glossary; children: ReactNode }) {
  return (
    <GlossaryContext.Provider value={glossary}>
      <Tooltip.Provider delayDuration={150}>{children}</Tooltip.Provider>
    </GlossaryContext.Provider>
  );
}
