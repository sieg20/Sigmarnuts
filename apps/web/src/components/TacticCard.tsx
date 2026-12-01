import type { BattleTacticCard } from '@aos/aos-data/schema';
import { RichText } from './RichText';

/** A battle tactic card's three objectives (Affray, Strike, Domination). */
export function TacticTiers({ card }: { card: BattleTacticCard }) {
  return (
    <ol className="space-y-2">
      {card.tiers.map((t) => (
        <li key={t.tier}>
          <span className="text-xs font-bold uppercase tracking-wide text-accent">{t.tier}</span>
          {t.title && <span className="font-semibold">: {t.title}</span>}
          <p className="leading-relaxed">
            <RichText text={t.text} />
          </p>
        </li>
      ))}
    </ol>
  );
}

export function TacticCard({ card }: { card: BattleTacticCard }) {
  return (
    <article className="rounded-xl border border-border bg-surface p-4 text-sm">
      <h4 className="mb-2 font-display text-lg font-bold">{card.name}</h4>
      <TacticTiers card={card} />
    </article>
  );
}
