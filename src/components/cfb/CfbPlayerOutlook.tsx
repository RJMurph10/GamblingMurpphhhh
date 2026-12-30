/** A college player's projected stats for his next game, next to the lines on them. */
import { useQuery } from "@tanstack/react-query";
import { MatchupText } from "@/components/shared/TeamText";
import { Panel, PanelHeader } from "@/components/shared/booth";
import { getCfbPlayerOutlook } from "@/lib/cfb/cfb.functions";

const LABEL: Record<string, string> = {
  "Pass yds": "Passing yards",
  "Pass att": "Pass attempts",
  "Pass TDs": "Passing TDs",
  "Rush yds": "Rushing yards",
  "Rec yds": "Receiving yards",
};
const show = (market: string, n: number) =>
  / yds$/.test(market) ? String(Math.round(n)) : n.toFixed(1);

export function CfbPlayerOutlook({ playerId }: { playerId: string }) {
  const { data: o } = useQuery({
    queryKey: ["cfb-player-outlook", playerId],
    queryFn: () => getCfbPlayerOutlook({ data: { playerId } }),
    staleTime: 10 * 60_000,
    retry: 1,
  });
  // the file keeps a game until its next run, so a finished one has to be left out here
  if (!o?.rows.length || Date.parse(o.date) + 5 * 3_600_000 < Date.now()) return null;
  return (
    <Panel padded={false}>
      <PanelHeader
        title="Next game projection"
        aside={
          <span className="font-mono text-[10px] text-mute">
            <MatchupText league="cfb" text={o.game} className="size-4" />
          </span>
        }
      />
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left font-mono text-[10px] uppercase tracking-wider text-faint">
            <th className="px-4 py-2 font-normal">Stat</th>
            <th className="px-2 py-2 text-right font-normal">Proj</th>
            <th className="px-2 py-2 text-right font-normal">Avg</th>
            <th className="px-2 py-2 text-right font-normal">Line</th>
            <th className="px-4 py-2 text-right font-normal">Under</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line/5 font-mono text-[12px] tabular-nums">
          {o.rows.map(([market, proj, avg, line, , under]) => (
            <tr key={market}>
              <td className="py-2 pl-4 font-sans text-sm">{LABEL[market] ?? market}</td>
              <td className="px-2 py-2 text-right font-semibold">{show(market, proj)}</td>
              <td className="px-2 py-2 text-right text-mute">{avg.toFixed(1)}</td>
              <td className="px-2 py-2 text-right text-mute">{line ?? "—"}</td>
              <td className="px-4 py-2 text-right">
                {under == null ? (
                  <span className="text-faint">—</span>
                ) : (
                  `${Math.round(under * 100)}%`
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="px-4 pb-3 pt-2 text-[11px] text-faint">
        From his role, recent form, the defense and the expected score. &quot;Under&quot; is the
        chance he finishes below the line. It can&apos;t know about late injuries or opt-outs.
      </p>
    </Panel>
  );
}
