import type { Metadata } from 'next';
import Link from 'next/link';
import { AbilityCard } from '@/components/AbilityCard';
import { OptionCard } from '@/components/OptionCard';
import { RichText } from '@/components/RichText';
import { TacticCard } from '@/components/TacticCard';
import { getCore } from '@/lib/data';
import { titleCase } from '@/lib/format';

export const metadata: Metadata = { title: 'Rules' };

const CATEGORY_LABEL = { weapon: 'Weapon Abilities', terrain: 'Terrain', other: 'Other' } as const;

const CORE_GROUPS = [
  [
    'core',
    'Core abilities',
    'Any unit can use these. Each unit can use at most 1 core ability per phase.',
  ],
  ['command', 'Commands', 'Cost command points (shown on the card).'],
  ['magic', 'Magic and prayers', 'For Wizards and Priests.'],
] as const;

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-20">
      <h2 className="mb-3 mt-10 border-b border-border pb-2 font-display text-2xl font-bold">
        {title}
      </h2>
      {children}
    </section>
  );
}

export default function RulesPage() {
  const core = getCore();
  const packs = [...core.battlePacks].filter((p) => p.kind === 'matched').reverse();
  const manifestationSlug = new Map(core.manifestations.map((m) => [m.name, m.slug]));
  const nav = [
    ['core-abilities', 'Core Abilities'],
    ['fury', 'Fury & Rage'],
    ['glossary', 'Glossary'],
    ['keyword-abilities', 'Keyword Abilities'],
    ['battle-tactics', 'Battle Tactics'],
    ['manifestations', 'Universal Manifestations'],
  ];

  return (
    <div>
      <h1 className="font-display text-4xl font-bold">Rules</h1>
      <p className="mt-1 text-muted">
        Core rules reference: core abilities and commands, weapon abilities, keyword abilities,
        battle tactic cards and universal manifestations. See also{' '}
        <Link href="/rules/regiments-of-renown" className="text-link underline">
          Regiments of Renown
        </Link>
        .
      </p>

      <nav className="sticky top-14 z-30 -mx-4 mt-6 flex gap-1 overflow-x-auto border-b border-border bg-bg/90 px-4 py-2 text-sm backdrop-blur">
        {nav.map(([id, label]) => (
          <a
            key={id}
            href={`#${id}`}
            className="whitespace-nowrap rounded-md px-2.5 py-1 text-muted hover:bg-surface-2 hover:text-text"
          >
            {label}
          </a>
        ))}
        <Link
          href="/rules/regiments-of-renown"
          className="whitespace-nowrap rounded-md px-2.5 py-1 text-muted hover:bg-surface-2 hover:text-text"
        >
          Regiments of Renown
        </Link>
      </nav>

      <Section id="core-abilities" title="Core Abilities">
        <p className="mb-4 max-w-3xl text-sm text-muted">
          Summarised in our own words from the {core.coreAbilities.source}. Check the official rules
          for exact wording.
        </p>
        {CORE_GROUPS.map(([group, title, blurb]) => (
          <div key={group} className="mb-8">
            <h3 className="font-display text-xl font-bold">{title}</h3>
            <p className="mb-3 text-sm text-muted">{blurb}</p>
            <div className="grid gap-3 md:grid-cols-2">
              {core.coreAbilities.abilities
                .filter((a) => a.group === group)
                .map((a) => (
                  <div
                    key={a.ability.id}
                    id={a.ability.id.replace(':', '-')}
                    className="scroll-mt-28"
                  >
                    <AbilityCard ability={a.ability} note={a.note} />
                  </div>
                ))}
            </div>
          </div>
        ))}
        <h3 className="mb-3 font-display text-xl font-bold">How they work</h3>
        <dl className="grid gap-3 md:grid-cols-2">
          {core.coreAbilities.notes
            .filter((n) => n.group !== 'season')
            .map((n) => (
              <div key={n.name} className="rounded-lg border border-border bg-surface p-3 text-sm">
                <dt className="mb-1 font-display text-base font-bold">{n.name}</dt>
                <dd className="leading-relaxed">
                  <RichText text={n.text} />
                </dd>
              </div>
            ))}
        </dl>
      </Section>

      <Section id="fury" title="Fury and Rage Dice">
        <p className="mb-4 max-w-3xl text-sm text-muted">
          Season rules of the {core.coreAbilities.season.name} battle pack: both players can use
          these abilities in that battle pack only. Summarised in our own words; check the handbook
          for exact wording.
        </p>
        <dl className="mb-6 grid gap-3 md:grid-cols-2">
          {core.coreAbilities.notes
            .filter((n) => n.group === 'season')
            .map((n) => (
              <div key={n.name} className="rounded-lg border border-border bg-surface p-3 text-sm">
                <dt className="mb-1 font-display text-base font-bold">{n.name}</dt>
                <dd className="leading-relaxed">
                  <RichText text={n.text} />
                </dd>
              </div>
            ))}
        </dl>
        <div className="grid gap-3 md:grid-cols-2">
          {core.coreAbilities.abilities
            .filter((a) => a.group === 'season')
            .map((a) => (
              <div key={a.ability.id} id={a.ability.id.replace(':', '-')} className="scroll-mt-28">
                <AbilityCard ability={a.ability} note={a.note} />
              </div>
            ))}
        </div>
      </Section>

      <Section id="glossary" title="Glossary">
        {(['weapon', 'terrain', 'other'] as const).map((cat) => {
          const rules = core.rules.filter((r) => r.category === cat);
          if (!rules.length) return null;
          return (
            <div key={cat} className="mb-6">
              <h3 className="mb-2 text-xs font-bold uppercase tracking-[0.15em] text-muted">
                {CATEGORY_LABEL[cat]}
              </h3>
              <dl className="grid gap-3 md:grid-cols-2">
                {rules.map((r) => (
                  <div
                    key={r.id}
                    className="rounded-lg border border-border bg-surface p-3 text-sm"
                  >
                    <dt className="mb-1 font-display text-base font-bold">{r.name}</dt>
                    <dd className="leading-relaxed">
                      <RichText text={r.text} />
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          );
        })}
      </Section>

      <Section id="keyword-abilities" title="Keyword Abilities">
        <div className="grid gap-3 md:grid-cols-2">
          {core.keywordAbilities.map((k) => (
            <div key={k.ability.id}>
              {k.keywords.length > 0 && (
                <p className="mb-1 text-xs text-muted">
                  <span className="keyword">{k.keywords.map(titleCase).join(', ')}</span>
                </p>
              )}
              <AbilityCard ability={k.ability} />
            </div>
          ))}
        </div>
      </Section>

      <Section id="battle-tactics" title="Battle Tactic Cards">
        {packs.map((pack) => {
          const cards = core.battleTacticCards.filter((c) => c.battlePacks.includes(pack.slug));
          if (!cards.length) return null;
          return (
            <div key={pack.slug} className="mb-8">
              <h3 className="mb-3 font-display text-xl font-bold">{pack.name}</h3>
              <div className="grid gap-3 md:grid-cols-2">
                {cards.map((c) => (
                  <TacticCard key={c.id} card={c} />
                ))}
              </div>
            </div>
          );
        })}
      </Section>

      <Section id="manifestations" title="Universal Manifestation Lores">
        <div className="space-y-3">
          {core.manifestationLores.map((l) => (
            <div key={l.id}>
              <OptionCard option={{ ...l, manifestations: [] }} />
              {l.manifestations.length > 0 && (
                <p className="mt-1.5 text-sm text-muted">
                  Warscrolls:{' '}
                  {l.manifestations.map((m, i) => (
                    <span key={m}>
                      {i > 0 && ', '}
                      {manifestationSlug.has(m) ? (
                        <Link
                          href={`/rules/unit/${manifestationSlug.get(m)}`}
                          className="text-link hover:underline"
                        >
                          {m}
                        </Link>
                      ) : (
                        m
                      )}
                    </span>
                  ))}
                </p>
              )}
            </div>
          ))}
        </div>
      </Section>
    </div>
  );
}
