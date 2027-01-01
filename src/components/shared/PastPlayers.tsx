/**
 * A past season's player tables and roster, NHL and MLB (basketball's are in PastHoops.tsx, football's in
 * TeamDetail.tsx).
 */
import type { ReactNode } from "react";
import { Panel, PanelHeader } from "@/components/shared/booth";
import type { PastPerson } from "@/lib/shared/past-teams";

export const PastNote = ({ children }: { children: ReactNode }) => (
  <Panel>
    <p className="py-6 text-center font-mono text-xs text-mute">{children}</p>
  </Panel>
);

/** Players' stats: a row is [place in the roster, ...stats], and each column reads one. */
export function PastPlayerTable<R extends [number, ...(number | null)[]]>({
  title,
  aside,
  rows,
  roster,
  cols,
  name,
}: {
  title: string;
  aside: string;
  rows: R[];
  roster: PastPerson[];
  cols: [label: string, text: (row: R) => string][];
  /** The player's name, linked when he has a page. */
  name?: (person: PastPerson) => ReactNode;
}) {
  if (!rows.length) return null;
  return (
    <Panel padded={false}>
      <PanelHeader title={title} aside={<span className="label-mono">{aside}</span>} />
      <div className="overflow-x-auto">
        <table className="w-full min-w-[480px] text-sm">
          <thead>
            <tr className="text-left font-mono text-[10px] uppercase tracking-wider text-faint">
              <th className="px-4 py-2 font-normal">Player</th>
              {cols.map(([l]) => (
                <th key={l} className="px-2 py-2 text-right font-normal">
                  {l}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line/5">
            {rows.map((row) => {
              const person = roster[row[0]]!;
              return (
                <tr key={person[0]} className="hover:bg-line/5">
                  <td className="whitespace-nowrap px-4 py-2.5">
                    {name ? name(person) : <span className="font-medium">{person[1]}</span>}
                    <span className="ml-2 font-mono text-[10px] text-faint">{person[3]}</span>
                  </td>
                  {cols.map(([l, text]) => (
                    <td
                      key={l}
                      className="whitespace-nowrap px-2 py-2.5 text-right font-mono text-[12px] tabular-nums"
                    >
                      {text(row)}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

/** Everyone on the team that season, in the order given, with the games each played. */
export function PastRoster({
  roster,
  games,
  order,
  aside,
  name,
}: {
  roster: PastPerson[];
  /** Games played by place in the roster; none before a season starts. */
  games?: Map<number, number>;
  /** Where a position sorts. */
  order: (position: string) => number;
  aside: string;
  name?: (person: PastPerson) => ReactNode;
}) {
  const rows = roster
    .map((person, i) => ({ person, gp: games?.get(i) ?? 0 }))
    .sort(
      (a, b) =>
        order(a.person[3]) - order(b.person[3]) ||
        Number(a.person[2] || 999) - Number(b.person[2] || 999),
    );
  return (
    <Panel padded={false}>
      <PanelHeader title="Roster" aside={<span className="label-mono">{aside}</span>} />
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left font-mono text-[10px] uppercase tracking-wider text-faint">
            <th className="px-4 py-2 font-normal">#</th>
            <th className="px-2 py-2 font-normal">Player</th>
            <th className="px-2 py-2 font-normal">Pos</th>
            {games ? <th className="px-4 py-2 text-right font-normal">GP</th> : null}
          </tr>
        </thead>
        <tbody className="divide-y divide-line/5">
          {rows.map(({ person, gp }) => (
            <tr key={person[0]} className="hover:bg-line/5">
              <td className="px-4 py-2.5 font-mono text-[11px] text-faint">{person[2]}</td>
              <td className="px-2 py-2.5">
                {name ? name(person) : <span className="font-medium">{person[1]}</span>}
              </td>
              <td className="px-2 py-2.5 font-mono text-[11px] text-mute">{person[3]}</td>
              {games ? (
                <td className="px-4 py-2.5 text-right font-mono text-[12px] tabular-nums">{gp}</td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}
