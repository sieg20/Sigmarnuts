import type { Option } from '@aos/aos-data/schema';
import { AbilityCard } from './AbilityCard';
import { Badge } from './Badge';
import { RichText } from './RichText';

/** A formation / enhancement / lore: name, points, restrictions and its abilities. */
export function OptionCard({ option }: { option: Option }) {
  return (
    <div className="rounded-xl border border-border bg-surface-2/50 p-3">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <h4 className="font-display text-lg font-bold">{option.name}</h4>
        {option.points ? <Badge variant="points">{option.points} pts</Badge> : null}
        {option.conditional && (
          <Badge title="Only available in some battle packs or seasons">Seasonal</Badge>
        )}
      </div>
      {option.restrictions && (
        <p className="mb-2 text-sm text-muted">
          <RichText text={option.restrictions} />
        </p>
      )}
      {option.manifestations.length > 0 && (
        <p className="mb-2 text-sm text-muted">Summons: {option.manifestations.join(', ')}</p>
      )}
      <div className="grid gap-3 md:grid-cols-2">
        {option.abilities.map((a) => (
          <AbilityCard key={a.id} ability={a} />
        ))}
      </div>
    </div>
  );
}
