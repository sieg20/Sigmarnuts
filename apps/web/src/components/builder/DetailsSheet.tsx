'use client';

import { choices, displayName, type Choice, type SelNode } from '@aos/roster';
import * as Dialog from '@radix-ui/react-dialog';
import { AbilityGrid } from '@/components/AbilityCard';
import { Badge } from '@/components/Badge';
import { RichText } from '@/components/RichText';
import { TacticTiers } from '@/components/TacticCard';
import type { Detail } from '@/lib/builder/details';
import { useEditor, type DetailsTarget } from './context';
import { useChoice } from './Options';
import { WarscrollBody } from './WarscrollPreview';

const detailName = (d: Detail) =>
  d.kind === 'option' ? d.option.name : d.kind === 'tactic' ? d.card.name : d.regiment.name;

/**
 * What a group of options does, side by side, with a button to pick each: battle formations,
 * lores, enhancements, battle tactic cards, Regiments of Renown.
 */
export function DetailsSheet({
  target,
  onClose,
}: {
  target: DetailsTarget | null;
  onClose: () => void;
}) {
  const { ev, details } = useEditor();
  const node = target?.nodeId ? ev.byId.get(target.nodeId) : undefined;
  const sel = node?.kind === 'selection' ? node : undefined;
  const offered = sel ? choices(ev, sel.id) : [];
  const items = (target?.entryIds ?? []).flatMap((id) => {
    const detail = details(id);
    return detail ? [{ id, detail, choice: offered.find((c) => c.entryId === id) }] : [];
  });

  return (
    <Dialog.Root open={!!target} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
        <Dialog.Content className="fixed inset-y-0 right-0 z-50 flex w-full max-w-2xl flex-col border-l border-border bg-bg shadow-xl">
          <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
            <Dialog.Title className="font-display text-xl font-bold">{target?.title}</Dialog.Title>
            <Dialog.Description className="sr-only">What each option does</Dialog.Description>
            <Dialog.Close className="rounded px-2 py-1 text-muted hover:bg-surface-2">
              Close
            </Dialog.Close>
          </div>
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
            {items.map(({ id, detail, choice }) => (
              <section key={id} className="rounded-xl border border-border bg-surface p-3">
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-lg font-bold">
                    {choice ? choice.name : displayName(detailName(detail))}
                  </h3>
                  <DetailBadges detail={detail} />
                  {sel && choice && (
                    <div className="ml-auto">
                      <PickButton
                        node={sel}
                        choice={choice}
                        alone={items.length === 1}
                        onPicked={onClose}
                      />
                    </div>
                  )}
                </div>
                <DetailBody detail={detail} />
              </section>
            ))}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function DetailBadges({ detail }: { detail: Detail }) {
  const points =
    detail.kind === 'option'
      ? detail.option.points
      : detail.kind === 'renown'
        ? detail.regiment.points
        : undefined;
  return (
    <>
      {points ? <Badge variant="points">{points} pts</Badge> : null}
      {detail.kind === 'option' && detail.option.conditional && (
        <Badge title="Only available in some battle packs or seasons">Seasonal</Badge>
      )}
    </>
  );
}

/**
 * Choose / remove an option from the sheet. Choosing closes the sheet when it shows just this
 * option, or when the slot takes only one; comparing several (tactic cards) keeps it open.
 */
function PickButton({
  node,
  choice,
  alone,
  onPicked,
}: {
  node: SelNode;
  choice: Choice;
  alone: boolean;
  onPicked: () => void;
}) {
  const { count, radio, required, canSwap, blocked, toggle } = useChoice(node, choice);
  const btn =
    'rounded-md border px-3 py-1 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50';
  if (count > 0)
    return (
      <div className="flex items-center gap-2">
        <span className="text-sm font-semibold text-accent">✓ Chosen</span>
        {!required && (
          <button
            type="button"
            onClick={toggle}
            className={`${btn} border-border hover:border-accent`}
          >
            Remove
          </button>
        )}
      </div>
    );
  return (
    <div className="flex items-center gap-2">
      {blocked && <span className="text-xs text-muted">{blocked}</span>}
      <button
        type="button"
        disabled={!!blocked}
        onClick={() => {
          toggle();
          if (radio || alone) onPicked();
        }}
        className={`${btn} border-accent bg-accent text-accent-contrast hover:opacity-90`}
      >
        {canSwap ? 'Choose instead' : 'Choose'}
      </button>
    </div>
  );
}

function DetailBody({ detail }: { detail: Detail }) {
  const { hasWarscroll, preview } = useEditor();
  if (detail.kind === 'tactic')
    return (
      <div className="text-sm">
        <TacticTiers card={detail.card} />
      </div>
    );

  if (detail.kind === 'renown') {
    const r = detail.regiment;
    return (
      <div className="space-y-3">
        <div className="text-sm">
          <div className="mb-1 font-semibold">Units</div>
          <ul className="space-y-1">
            {r.units.map((u) => (
              <li key={u.id} className="flex items-center gap-2">
                <span>
                  {u.count > 1 ? `${u.count} × ` : ''}
                  {u.name}
                </span>
                {hasWarscroll(u.id) && (
                  <button
                    type="button"
                    onClick={() => preview(u.id, u.name)}
                    className="text-link hover:underline"
                  >
                    Warscroll
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
        {r.abilities.length > 0 && <AbilityGrid abilities={r.abilities} />}
      </div>
    );
  }

  const { option, summons } = detail;
  const unseen = option.manifestations.filter((n) => !summons.some((s) => s.unit.name === n));
  return (
    <div className="space-y-3">
      {option.restrictions && (
        <p className="text-sm text-muted">
          <RichText text={option.restrictions} />
        </p>
      )}
      {option.abilities.length > 0 ? (
        <AbilityGrid abilities={option.abilities} />
      ) : (
        !summons.length && <p className="text-sm text-muted">No rules text in the data.</p>
      )}
      {summons.length > 0 && (
        <div className="space-y-2">
          <div className="text-sm font-semibold">Manifestations</div>
          {summons.map((s) => (
            <details key={s.unit.id} className="rounded-lg border border-border bg-bg">
              <summary className="cursor-pointer px-3 py-2 font-semibold">{s.unit.name}</summary>
              <div className="space-y-4 border-t border-border p-3">
                <WarscrollBody unit={s.unit} href={s.href} />
              </div>
            </details>
          ))}
        </div>
      )}
      {unseen.length > 0 && (
        <p className="text-sm text-muted">
          {summons.length ? 'Also summons' : 'Summons'}: {unseen.join(', ')}
        </p>
      )}
    </div>
  );
}
