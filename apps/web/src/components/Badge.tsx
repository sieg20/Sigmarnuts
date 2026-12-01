import type { ReactNode } from 'react';

const VARIANTS = {
  neutral: 'bg-surface-2 text-muted',
  accent: 'bg-accent text-accent-contrast',
  points: 'bg-[var(--tone-red)] text-white',
  wizard: 'bg-[var(--tone-blue)] text-white',
  priest: 'bg-[var(--tone-yellow)] text-black',
} as const;

export function Badge({
  children,
  variant = 'neutral',
  className = '',
  title,
}: {
  children: ReactNode;
  variant?: keyof typeof VARIANTS;
  className?: string;
  title?: string;
}) {
  return (
    <span
      title={title}
      className={`inline-flex items-center rounded px-1.5 py-0.5 align-middle text-[10px] font-semibold uppercase tracking-wide ${VARIANTS[variant]} ${className}`}
    >
      {children}
    </span>
  );
}
