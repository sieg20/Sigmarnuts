'use client';

import { evaluate, type Roster } from '@aos/roster';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { loadCatalog } from '@/lib/builder/catalog';
import { buildRoster, parseList, resolveArmy, type ImportResult } from '@/lib/builder/import';
import { armyOf, battlePackOf, toSaved } from '@/lib/builder/saved';
import { decodeRoster } from '@/lib/builder/share';
import { putList } from '@/lib/builder/store';
import { listToText } from '@/lib/builder/text';
import type { BuilderContext } from '@/lib/builder/types';
import { buildView } from '@/lib/builder/view';
import { withBase } from '@/lib/base-path';
import { replay } from '@/lib/play/game';
import { snapshotRoster } from '@/lib/play/lists';
import { allGames, putGame } from '@/lib/play/store';
import type { SavedGame } from '@/lib/play/types';

const GRAND_ALLIANCES = ['Order', 'Chaos', 'Death', 'Destruction'] as const;

const field = 'rounded-md border border-border bg-bg px-3 py-2 text-sm';
const primary =
  'rounded-md bg-accent px-4 py-2 font-semibold text-accent-contrast disabled:opacity-50';

/** `/lists/import`: paste a list as text, or open a share link (`#<code>`). */
export function ImportList({ ctx }: { ctx: BuilderContext }) {
  const [code, setCode] = useState<string | null>(null);
  useEffect(() => {
    const read = () => setCode(location.hash.slice(1) || null);
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);
  return code ? <SharedList ctx={ctx} code={code} /> : <PasteList ctx={ctx} />;
}

/** A list from a share link: show it, then save it. */
function SharedList({ ctx, code }: { ctx: BuilderContext; code: string }) {
  const router = useRouter();
  const [state, setState] = useState<
    | { status: 'loading' }
    | { status: 'error'; message: string }
    | { status: 'ok'; roster: Roster; text: string; points: number; errors: number }
  >({ status: 'loading' });
  const [busy, setBusy] = useState(false);
  const [games, setGames] = useState<SavedGame[]>([]);

  useEffect(() => {
    allGames()
      .then((all) => setGames(all.filter((g) => !replay(g.setup, g.events).over)))
      .catch(() => {});
  }, []);

  useEffect(() => {
    let live = true;
    (async () => {
      const roster = await decodeRoster(code);
      const army = armyOf(ctx, roster);
      if (!army) throw new Error("This list's army isn't in this version of the app.");
      const cat = await loadCatalog(ctx, army.id);
      const view = buildView(evaluate(cat, roster), ctx.index);
      const text = listToText(view, {
        name: roster.name,
        armyName: army.name,
        battlePack: battlePackOf(ctx, roster)?.name ?? '',
      });
      return { roster, text, points: view.points, errors: view.errorCount };
    })()
      .then((ok) => live && setState({ status: 'ok', ...ok }))
      .catch(
        (e) =>
          live &&
          setState({
            status: 'error',
            message: e instanceof Error ? e.message : "This link doesn't hold a list.",
          }),
      );
    return () => {
      live = false;
    };
  }, [ctx, code]);

  if (state.status === 'loading') return <p className="text-muted">Opening the shared list…</p>;
  if (state.status === 'error')
    return (
      <div className="space-y-3">
        <p className="text-[var(--tone-red)]">Couldn&apos;t open this link: {state.message}</p>
        <Link href="/lists" className="text-link hover:underline">
          Back to my lists
        </Link>
      </div>
    );

  const save = async () => {
    setBusy(true);
    const army = armyOf(ctx, state.roster)!;
    const cat = await loadCatalog(ctx, army.id);
    const view = buildView(evaluate(cat, state.roster), ctx.index);
    await putList(toSaved(ctx, state.roster, view));
    router.push(`/lists/edit?id=${state.roster.id}`);
  };

  /** Make it the opponent's list in a game in progress (a copy: nothing goes in My lists). */
  const addToGame = async (game: SavedGame) => {
    setBusy(true);
    try {
      const opponentList = await snapshotRoster(ctx, state.roster);
      await putGame({ ...game, setup: { ...game.setup, opponentList }, updatedAt: Date.now() });
      router.push(`/play/game?id=${game.id}`);
    } catch {
      setBusy(false);
    }
  };
  const secondary =
    'rounded-md border border-border bg-surface px-3 py-2 text-sm font-semibold hover:bg-surface-2 disabled:opacity-50';

  return (
    <div className="space-y-4">
      <p className="text-muted">
        Someone shared this list with you. Playing against it? Use it as your opponent&apos;s list
        (it stays with that game). Or save it to your lists to edit it.
      </p>
      <p className="text-sm text-muted">
        {state.points} pts ·{' '}
        {state.errors ? `${state.errors} problem${state.errors === 1 ? '' : 's'}` : 'legal'}
      </p>
      <section className="space-y-2 rounded-xl border border-border bg-surface p-3">
        <h2 className="font-semibold">Use as my opponent&apos;s list</h2>
        <div className="flex flex-wrap gap-2">
          {/* A full page load, so the new game page reads the #fragment when it starts. */}
          <a href={withBase(`/play/new#opponent=${code}`)} className={primary}>
            In a new game
          </a>
          {games.map((g) => (
            <button
              key={g.id}
              type="button"
              className={secondary}
              disabled={busy}
              onClick={() => addToGame(g)}
            >
              In my game with {g.setup.list.name}
              {g.setup.opponentName ? ` vs ${g.setup.opponentName}` : ''}
              {g.setup.opponentList ? ' (replaces their list)' : ''}
            </button>
          ))}
        </div>
      </section>
      <button type="button" className={secondary} disabled={busy} onClick={save}>
        Save to my lists
      </button>
      <pre className="overflow-x-auto whitespace-pre-wrap rounded-xl border border-border bg-surface p-4 text-sm">
        {state.text}
      </pre>
    </div>
  );
}

/** A list pasted as text (the official app's export, or ours). */
function PasteList({ ctx }: { ctx: BuilderContext }) {
  const router = useRouter();
  const [text, setText] = useState('');
  const parsed = useMemo(() => parseList(text), [text]);
  const found = useMemo(() => resolveArmy(parsed, ctx.armies, ctx.index), [parsed, ctx]);
  // What the user picked overrides what was found in the text.
  const [armyChoice, setArmyChoice] = useState('');
  const [packChoice, setPackChoice] = useState('');
  const armyId = armyChoice || found.army?.id || '';
  const packId = packChoice || found.battlePackId || ctx.index.battlePacks.at(-1)?.id || '';
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<(ImportResult & { id: string }) | null>(null);

  const units = parsed.sections.reduce((n, s) => n + s.units.length, 0);

  async function run() {
    const army = ctx.armies.find((a) => a.id === armyId);
    if (!army) return;
    setBusy(true);
    setError(null);
    try {
      const cat = await loadCatalog(ctx, army.id);
      const res = buildRoster(cat, ctx.index, parsed, {
        catalogueId: army.id,
        armyName: army.name,
        forceEntryId: packId,
      });
      await putList(toSaved(ctx, res.roster, buildView(evaluate(cat, res.roster), ctx.index)));
      if (!res.unmatched.length && !res.repriced.length)
        router.push(`/lists/edit?id=${res.roster.id}`);
      else {
        setResult({ ...res, id: res.roster.id });
        setBusy(false);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  if (result)
    return (
      <div className="space-y-4">
        <p>
          <strong>Imported and saved.</strong> Check these before you play:
        </p>
        {result.unmatched.length > 0 && (
          <section className="rounded-xl border border-border bg-surface p-4">
            <h2 className="mb-1 font-semibold">Not found in this army</h2>
            <p className="mb-2 text-sm text-muted">
              Left out: the name didn&apos;t match anything the list could take here (a typo, a unit
              from another army, or something the rules no longer allow).
            </p>
            <ul className="list-disc pl-5 text-sm">
              {result.unmatched.map((u, i) => (
                <li key={i}>{u}</li>
              ))}
            </ul>
          </section>
        )}
        {result.repriced.length > 0 && (
          <section className="rounded-xl border border-border bg-surface p-4">
            <h2 className="mb-1 font-semibold">Points have changed</h2>
            <p className="mb-2 text-sm text-muted">The list now uses today&apos;s points.</p>
            <ul className="list-disc pl-5 text-sm">
              {result.repriced.map((u, i) => (
                <li key={i}>
                  {u.name}: {u.written} → {u.now}
                </li>
              ))}
            </ul>
          </section>
        )}
        <Link href={`/lists/edit?id=${result.id}`} className={`inline-block ${primary}`}>
          Open the list
        </Link>
      </div>
    );

  return (
    <div className="space-y-4">
      <p className="text-muted">
        Paste a list from the official app or another builder. Units, enhancements and lores are
        matched by name and checked like any list you build here.
      </p>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={14}
        spellCheck={false}
        placeholder={
          'Paste a list here, exported from the official app or another builder.\n\nMy list 2000/2000 pts\n\nStormcast Eternals\nGeneral’s Handbook 2026-27\n…'
        }
        className={`${field} w-full font-mono`}
      />
      {text.trim() && (
        <div className="space-y-3 rounded-xl border border-border bg-surface p-4">
          <p className="text-sm text-muted">
            Found {parsed.sections.length} regiment{parsed.sections.length === 1 ? '' : 's'} and{' '}
            {units} unit{units === 1 ? '' : 's'}
            {parsed.name ? ` in “${parsed.name}”` : ''}.
            {!found.army && ' The text doesn’t name the army: pick it below.'}
          </p>
          <div className="flex flex-wrap gap-3">
            <label className="flex flex-col gap-1 text-sm">
              Army
              <select
                value={armyId}
                onChange={(e) => setArmyChoice(e.target.value)}
                className={field}
              >
                <option value="">Choose the army…</option>
                {GRAND_ALLIANCES.map((ga) => (
                  <optgroup key={ga} label={ga}>
                    {ctx.armies
                      .filter((a) => a.grandAlliance === ga)
                      .sort((a, b) => a.name.localeCompare(b.name))
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                          {a.legends ? ' (Legends)' : ''}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm">
              Battle pack
              <select
                value={packId}
                onChange={(e) => setPackChoice(e.target.value)}
                className={field}
              >
                {ctx.index.battlePacks.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <button type="button" className={primary} disabled={!armyId || busy} onClick={run}>
            {busy ? 'Importing…' : 'Import list'}
          </button>
          {error && <p className="text-sm text-[var(--tone-red)]">{error}</p>}
        </div>
      )}
    </div>
  );
}
