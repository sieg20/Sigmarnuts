'use client';

import type { BattleTacticCard } from '@aos/aos-data/schema';
import * as Dialog from '@radix-ui/react-dialog';
import { useState } from 'react';
import { RichText } from '@/components/RichText';
import { ROUNDS, roundCp, tacticKey, total, type GameState } from '@/lib/play/game';
import type { GameSetup, NewEvent, Side } from '@/lib/play/types';

/**
 * Victory points per round for both sides, and each side's battle tactic cards (the opponent's
 * when their list is in the game).
 */
export function ScorePanel({
  state,
  setup,
  tactics,
  theirTactics = [],
  dispatch,
  compact = false,
}: {
  state: GameState;
  setup: GameSetup;
  tactics: BattleTacticCard[];
  theirTactics?: BattleTacticCard[];
  dispatch: (e: NewEvent) => void;
  /** Just this round's controls (the end-of-turn reminder). */
  compact?: boolean;
}) {
  const current = Math.min(Math.max(state.round, 1), ROUNDS);
  const opp = setup.opponentName || 'Opponent';
  const step = (side: Side, delta: number) => dispatch({ t: 'vp', side, delta });

  const counter = (side: Side, label: string) => (
    <div className="flex items-center justify-between gap-3">
      <span className="min-w-0 truncate font-semibold">{label}</span>
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => step(side, -1)}
          disabled={state.over || !state.vp[side][current - 1]}
          aria-label={`Remove a victory point from ${label}`}
          className="h-10 w-10 rounded-md border border-border text-lg hover:bg-surface-2 disabled:opacity-40"
        >
          −
        </button>
        <span className="w-12 text-center font-display text-2xl font-bold tabular-nums">
          {state.vp[side][current - 1]}
        </span>
        <button
          type="button"
          onClick={() => step(side, 1)}
          disabled={state.over}
          aria-label={`Add a victory point to ${label}`}
          className="h-10 w-10 rounded-md border border-border text-lg hover:bg-surface-2 disabled:opacity-40"
        >
          +
        </button>
        <span className="w-14 text-right text-sm text-muted tabular-nums">
          {total(state, side)} total
        </span>
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      <section className="space-y-2 rounded-xl border border-border bg-surface p-3">
        <h3 className="font-display text-lg font-bold">Victory points · round {current}</h3>
        {counter('me', 'You')}
        {counter('opponent', opp)}
      </section>

      {!compact && (
        <section className="overflow-x-auto rounded-xl border border-border bg-surface">
          <table className="w-full text-sm tabular-nums">
            <thead>
              <tr className="border-b border-border text-muted">
                <th className="px-3 py-2 text-left font-semibold"> </th>
                {Array.from({ length: ROUNDS }, (_, i) => (
                  <th
                    key={i}
                    className={`px-2 py-2 text-center font-semibold ${i + 1 === state.round ? 'text-accent' : ''}`}
                  >
                    R{i + 1}
                  </th>
                ))}
                <th className="px-3 py-2 text-right font-semibold">Total</th>
              </tr>
            </thead>
            <tbody>
              {(['me', 'opponent'] as const).map((side) => (
                <tr key={side} className="border-b border-border last:border-b-0">
                  <th className="max-w-32 truncate px-3 py-2 text-left font-semibold">
                    {side === 'me' ? 'You' : opp}
                  </th>
                  {state.vp[side].map((v, i) => (
                    <td key={i} className="px-2 py-2 text-center">
                      {i < state.round ? v : '–'}
                    </td>
                  ))}
                  <td className="px-3 py-2 text-right font-display text-lg font-bold">
                    {total(state, side)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {/* At the end of a turn, just the tactics of the player whose turn it is. */}
      {(!compact || state.active !== 'opponent') && (
        <TacticList
          side="me"
          title="Your battle tactics"
          cards={tactics}
          state={state}
          dispatch={dispatch}
          compact={compact}
        />
      )}
      {(!compact || state.active === 'opponent') && (
        <TacticList
          side="opponent"
          title={`${opp}'s battle tactics`}
          cards={theirTactics}
          state={state}
          dispatch={dispatch}
          compact={compact}
        />
      )}
      {tactics.length + theirTactics.length > 0 && (
        <p className="text-xs text-muted">
          Marking a tactic doesn't add points: add the victory points above.
        </p>
      )}
    </div>
  );
}

/** Start a battle round: who takes the first turn, and who is the underdog. */
function TacticList({
  side,
  title,
  cards,
  state,
  dispatch,
  compact,
}: {
  side: Side;
  title: string;
  cards: BattleTacticCard[];
  state: GameState;
  dispatch: (e: NewEvent) => void;
  compact: boolean;
}) {
  if (!cards.length) return null;
  return (
    <section className="space-y-2">
      <h3 className="font-display text-lg font-bold">{title}</h3>
      {cards.map((card) => (
        <div key={card.id} className="rounded-xl border border-border bg-surface">
          <div className="border-b border-border px-3 py-2 font-semibold">{card.name}</div>
          <ul className="divide-y divide-border">
            {card.tiers.map((t) => {
              const done = state.tactics.get(tacticKey(side, card.id, t.tier));
              return (
                <li key={t.tier} className="flex items-start gap-3 px-3 py-2 text-sm">
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold">
                      {t.title} <span className="font-normal text-muted">· {t.tier}</span>
                    </div>
                    {!compact && (
                      <p className="text-muted">
                        <RichText text={t.text} />
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={state.over || state.round === 0}
                    onClick={() =>
                      dispatch({
                        t: 'tactic',
                        card: card.id,
                        tier: t.tier,
                        ...(side === 'opponent' && { side }),
                      })
                    }
                    className={`shrink-0 rounded-md border px-2.5 py-1.5 text-xs font-semibold disabled:opacity-40 ${
                      done
                        ? 'border-[var(--tone-green)] bg-[var(--tone-green)] text-white'
                        : 'border-border hover:bg-surface-2'
                    }`}
                  >
                    {done ? `Done · R${done.round}` : 'Completed'}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </section>
  );
}

export function RoundDialog({
  open,
  onOpenChange,
  state,
  setup,
  suggestedUnderdog,
  onStart,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  state: GameState;
  setup: GameSetup;
  suggestedUnderdog: Side | null;
  onStart: (first: Side, underdog: Side | null) => void;
}) {
  const [underdog, setUnderdog] = useState<Side | null>(suggestedUnderdog);
  const opp = setup.opponentName || 'Opponent';
  const round = state.round + 1;
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(o) => {
        if (o) setUnderdog(suggestedUnderdog);
        onOpenChange(o);
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50" />
        <Dialog.Content className="fixed inset-x-0 bottom-0 z-50 mx-auto max-w-md space-y-4 rounded-t-xl border border-border bg-surface p-4 shadow-xl sm:bottom-auto sm:top-[15vh] sm:rounded-xl">
          <Dialog.Title className="font-display text-2xl font-bold">
            Battle round {round}
          </Dialog.Title>
          <Dialog.Description className="text-sm text-muted">
            {round === 1
              ? 'Who takes the first turn?'
              : 'Roll off for priority. Who takes the first turn?'}
          </Dialog.Description>
          <fieldset>
            <legend className="mb-1 text-sm font-semibold">Underdog</legend>
            <div className="flex gap-1">
              {([null, 'me', 'opponent'] as const).map((s) => (
                <button
                  key={s ?? 'none'}
                  type="button"
                  onClick={() => setUnderdog(s)}
                  className={`flex-1 rounded-md border px-2 py-1.5 text-sm ${
                    underdog === s ? 'border-accent bg-accent/10 font-semibold' : 'border-border'
                  }`}
                >
                  {s === null ? 'None' : s === 'me' ? 'You' : opp}
                </button>
              ))}
            </div>
            <p className="mt-1 text-xs text-muted">
              The side with fewer victory points. You get {roundCp(setup, underdog)} command points
              this round.
            </p>
          </fieldset>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onStart('me', underdog)}
              className="rounded-md bg-accent px-3 py-3 font-semibold text-accent-contrast"
            >
              I go first
            </button>
            <button
              type="button"
              onClick={() => onStart('opponent', underdog)}
              className="rounded-md border border-border px-3 py-3 font-semibold hover:bg-surface-2"
            >
              {opp} goes first
            </button>
          </div>
          <Dialog.Close className="w-full rounded-md px-3 py-2 text-sm text-muted hover:bg-surface-2">
            Not yet
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
