'use client';

import * as Tooltip from '@radix-ui/react-tooltip';
import { useState, type ReactNode } from 'react';
import { lookupGlossary } from '@/lib/glossary';
import { useGlossary } from './Providers';
import { RichText } from './RichText';

/**
 * A keyword or weapon ability. When the glossary knows it, it gets a dotted underline and a
 * tooltip with the rule. Opens on hover and keyboard focus, and on tap/click (for touch screens,
 * where hover doesn't exist).
 */
export function Term({
  term,
  children,
  className = '',
}: {
  term: string;
  children?: ReactNode;
  className?: string;
}) {
  const entry = lookupGlossary(useGlossary(), term);
  const [open, setOpen] = useState(false);
  const label = children ?? term;
  if (!entry) return <span className={className}>{label}</span>;
  return (
    <Tooltip.Root open={open} onOpenChange={setOpen}>
      <Tooltip.Trigger asChild>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={`cursor-help underline decoration-dotted decoration-muted underline-offset-2 ${className}`}
        >
          {label}
        </button>
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content
          sideOffset={6}
          collisionPadding={12}
          onPointerDownOutside={() => setOpen(false)}
          className="z-50 max-w-xs rounded-lg border border-border bg-surface px-3 py-2 text-sm leading-relaxed text-text shadow-lg"
        >
          <div className="mb-1 font-semibold">{entry.name}</div>
          <RichText text={entry.text} plainKeywords />
          <Tooltip.Arrow className="fill-border" />
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}
