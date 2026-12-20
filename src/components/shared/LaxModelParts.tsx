/**
 * Pieces of the lacrosse Model pages (GamblingCLAX, GamblingPLL): the every-game record by season and
 * a fitted model's weights.
 */
import { Panel, PanelHeader } from "@/components/shared/booth";

type Rec = Record<string, [number, number, number]>;

const BREAKEVEN = 0.5238;

function cell(r: [number, number, number] | undefined, line: number) {
  if (!r || r[0] + r[1] === 0) return <span className="text-faint">—</span>;
  const p = r[0] / (r[0] + r[1]);
  return (
    <>
      <div>
        {r[0]}-{r[1]}
        {r[2] ? `-${r[2]}` : ""}
      </div>
      <div className={p >= line ? "text-win" : "text-loss"}>{(100 * p).toFixed(1)}%</div>
    </>
  );
}

/** Every-game picks (winner, against the spread, over/under) by season, with all seasons. */
export function EveryGameTable({
  every,
  note,
}: {
  every: Partial<Record<"winner" | "ats" | "ou", Rec>>;
  note: string;
}) {
  const seasons = [...new Set(Object.values(every).flatMap((r) => Object.keys(r ?? {})))].sort();
  const kinds = [
    ["winner", "Winners", 0.5],
    ["ats", "Against the spread", BREAKEVEN],
    ["ou", "Over/under", BREAKEVEN],
  ] as const;
  const total = (r?: Rec): [number, number, number] =>
    Object.values(r ?? {}).reduce<[number, number, number]>(
      (t, v) => [t[0] + v[0], t[1] + v[1], t[2] + v[2]],
      [0, 0, 0],
    );
  return (
    <Panel padded={false}>
      <PanelHeader
        title="Every game"
        aside={<span className="label-mono">a pick on every lined game</span>}
      />
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] text-sm">
          <thead>
            <tr className="text-right font-mono text-[10px] uppercase tracking-wider text-faint">
              <th className="px-4 py-2 text-left font-normal">Pick</th>
              {seasons.map((s) => (
                <th key={s} className="px-2 py-2 font-normal">
                  {s}
                </th>
              ))}
              <th className="px-4 py-2 font-normal">All</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line/5">
            {kinds.map(([k, label, line]) => (
              <tr key={k} className="text-right">
                <td className="px-4 py-2 text-left font-semibold">{label}</td>
                {seasons.map((s) => (
                  <td
                    key={s}
                    className="whitespace-nowrap px-2 py-2 font-mono text-xs tabular-nums"
                  >
                    {cell(every[k]?.[s], line)}
                  </td>
                ))}
                <td className="whitespace-nowrap px-4 py-2 font-mono text-xs font-semibold tabular-nums">
                  {cell(total(every[k]), line)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="border-t border-line/10 px-4 py-2 font-mono text-[10px] text-faint">{note}</p>
    </Panel>
  );
}

/** A fitted model's weights, biggest first (goals per standard deviation of each input). */
export function WeightsTable({
  title,
  aside,
  features,
  weights,
  labels,
}: {
  title: string;
  aside: string;
  features: string[];
  weights: number[];
  labels: Record<string, string>;
}) {
  const rows = features
    .map((f, i) => [labels[f] ?? f, weights[i]] as const)
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  return (
    <Panel padded={false}>
      <PanelHeader title={title} aside={<span className="label-mono">{aside}</span>} />
      <table className="w-full text-sm">
        <tbody className="divide-y divide-line/5">
          {rows.map(([k, w]) => (
            <tr key={k}>
              <td className="px-4 py-2">{k}</td>
              <td className="px-4 py-2 text-right font-mono text-xs tabular-nums">
                {w > 0 ? "+" : ""}
                {w.toFixed(2)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}
