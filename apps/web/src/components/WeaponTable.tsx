import type { Weapon } from '@aos/aos-data/schema';
import { formatRend } from '@/lib/format';
import { Term } from './Term';

export function WeaponTable({ title, weapons }: { title: string; weapons: Weapon[] }) {
  if (!weapons.length) return null;
  const ranged = weapons[0]!.type === 'ranged';
  const cols = ranged
    ? ['Rng', 'Atk', 'Hit', 'Wnd', 'Rnd', 'Dmg']
    : ['Atk', 'Hit', 'Wnd', 'Rnd', 'Dmg'];
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-surface">
      <h3 className="bg-surface-2 px-3 py-2 font-display font-bold">{title}</h3>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-xs uppercase tracking-wide text-muted">
              <th className="px-3 py-2 text-left font-semibold">Weapon</th>
              {cols.map((c) => (
                <th key={c} className="px-1 py-2 text-center sm:px-2 font-semibold">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {weapons.map((w) => (
              <tr key={w.name} className="border-b border-border last:border-b-0">
                <td className="px-3 py-2">
                  <div className="font-medium">
                    {w.name}
                    {w.optional && (
                      <span className="ml-1.5 text-xs font-normal text-muted">(option)</span>
                    )}
                  </div>
                  {w.abilities.length > 0 && (
                    <div className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-muted">
                      {w.abilities.map((a) => (
                        <Term key={a} term={a} />
                      ))}
                    </div>
                  )}
                </td>
                {ranged && (
                  <td className="px-1 py-2 text-center sm:px-2 tabular-nums">{w.range}</td>
                )}
                <td className="px-1 py-2 text-center sm:px-2 tabular-nums">{w.attacks}</td>
                <td className="px-1 py-2 text-center sm:px-2 tabular-nums">{w.hit}</td>
                <td className="px-1 py-2 text-center sm:px-2 tabular-nums">{w.wound}</td>
                <td className="px-1 py-2 text-center sm:px-2 tabular-nums">{formatRend(w.rend)}</td>
                <td className="px-1 py-2 text-center sm:px-2 tabular-nums">{w.damage}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
