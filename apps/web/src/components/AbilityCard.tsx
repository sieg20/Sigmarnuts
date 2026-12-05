import type { Ability } from '@aos/aos-data/schema';
import type { ReactNode } from 'react';
import { abilityHeader, abilityTone } from '@/lib/format';
import { RichText } from './RichText';

/** An ability as a warscroll-style card with a coloured timing band. */
export function AbilityCard({
  ability,
  note,
  footer,
  muted,
}: {
  ability: Ability;
  note?: string;
  /** Controls under the card (play mode's "Use" button). */
  footer?: ReactNode;
  /** Greyed out (used up). */
  muted?: boolean;
}) {
  const tone = abilityTone(ability);
  const header = abilityHeader(ability);
  const value =
    (ability.castingValue && `Casting value ${ability.castingValue}`) ||
    (ability.chantingValue && `Chanting value ${ability.chantingValue}`) ||
    (ability.cost && `${ability.cost} CP`);
  return (
    <article
      className={`tone-${tone} overflow-hidden rounded-lg border border-border bg-surface text-sm leading-relaxed ${muted ? 'opacity-55' : ''}`}
    >
      <div className="flex items-center justify-between gap-2 bg-[var(--tone)] px-3 py-1.5 text-xs font-semibold text-white">
        <span>{header || ' '}</span>
        {value && <span className="shrink-0 rounded bg-black/25 px-1.5 py-0.5">{value}</span>}
      </div>
      <div className="space-y-1.5 px-3 py-2.5">
        <h4 className="font-display text-base font-bold">{ability.name}</h4>
        {ability.declare && (
          <p>
            <span className="font-semibold">Declare: </span>
            <RichText text={ability.declare} />
          </p>
        )}
        {ability.usedBy && (
          <p>
            <span className="font-semibold">Used by: </span>
            <RichText text={ability.usedBy} />
          </p>
        )}
        {ability.effect && (
          <p>
            <span className="font-semibold">Effect: </span>
            <RichText text={ability.effect} />
          </p>
        )}
        {Object.entries(ability.extra).map(([k, v]) => (
          <p key={k}>
            <span className="font-semibold">{k}: </span>
            <RichText text={v} />
          </p>
        ))}
        {ability.keywords.length > 0 && (
          <p className="pt-1 text-xs text-muted">
            <span className="font-semibold">Keywords: </span>
            <span className="keyword">{ability.keywords.join(', ')}</span>
          </p>
        )}
        {note && <p className="border-t border-border pt-1.5 text-xs text-muted">{note}</p>}
      </div>
      {footer}
    </article>
  );
}

export function AbilityGrid({ abilities }: { abilities: Ability[] }) {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {abilities.map((a) => (
        <AbilityCard key={a.id} ability={a} />
      ))}
    </div>
  );
}
