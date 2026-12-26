/** NBA model props: today's rebound and block unders, then the live record by star level at one unit a bet. */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Panel, PanelHeader } from "@/components/shared/booth";
import { PropTeam } from "@/components/shared/PropTeam";
import {
  MODEL_PROPS_BACKTEST,
  modelPropsRecord,
  type ModelPropPick,
  type ModelPropsRecord,
} from "@/lib/nba/nba-model-props";
import { getNbaModelProps } from "@/lib/nba/nba-model-props.functions";

const odds = (p: number) => (p > 0 ? `+${p}` : `−${-p}`);
const signed = (n: number, digits = 1) => `${n < 0 ? "−" : "+"}${Math.abs(n).toFixed(digits)}`;
const when = (iso: string) =>
  new Date(iso).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" });
const starsOf = (n: number) => "★".repeat(n);

function recordText(r: ModelPropsRecord) {
  if (r.wins + r.losses + r.pushes === 0) return "No results yet";
  return `${r.wins}-${r.losses}${r.pushes ? `-${r.pushes}` : ""} · ${signed(r.units)}u`;
}

function PickRow({ p }: { p: ModelPropPick }) {
  const color =
    p.result === "win" ? "text-win" : p.result === "loss" ? "text-loss" : "text-foreground";
  return (
    <li className="flex items-start gap-3 px-4 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-sm">
          <PropTeam league="nba" abbr={p.team} />
          <span className="truncate">{p.player}</span>
          {p.stars ? (
            <span className="shrink-0 font-mono text-[11px] text-acc">{starsOf(p.stars)}</span>
          ) : null}
        </p>
        <p className="mt-0.5 text-[11px] text-mute">
          Proj {p.proj.toFixed(1)} · {Math.round(p.chance * 100)}% to win · edge{" "}
          {signed(p.edge * 100)}
        </p>
        <p className="font-mono text-[10px] text-faint">
          {p.game} · <span suppressHydrationWarning>{when(p.date)}</span>
        </p>
      </div>
      <div className="shrink-0 text-right">
        <p className="text-sm">
          Under {p.line} <span className="font-mono text-[11px] text-mute">{odds(p.price)}</span>
        </p>
        <p className={`font-mono text-[11px] ${p.result ? color : "text-faint"}`}>
          {p.result === "void"
            ? "Void"
            : p.actual !== undefined
              ? `${p.market}: ${p.actual}`
              : p.market}
        </p>
        {p.result ? null : (
          <p className="font-mono text-[10px] text-faint">OK to {odds(p.worst)}</p>
        )}
      </div>
    </li>
  );
}

export function NbaModelProps() {
  const q = useQuery({
    queryKey: ["nba-model-props"],
    queryFn: () => getNbaModelProps(),
    staleTime: 5 * 60_000,
    retry: 1,
  });
  const [all, setAll] = useState(false);
  const picks = q.data?.picks ?? [];
  const bets = picks.filter((p) => p.stars > 0);
  const now = Date.now();
  const upcoming = bets.filter((p) => !p.result && Date.parse(p.date) > now);
  const graded = bets.filter((p) => p.result).reverse();
  const shown = all ? graded : graded.slice(0, 6);
  const tracked = modelPropsRecord(picks.filter((p) => p.stars === 0));
  return (
    <Panel padded={false}>
      <PanelHeader
        title="Model picks"
        aside={<span className="label-mono">Live: {recordText(modelPropsRecord(bets))}</span>}
      />
      {upcoming.length ? (
        <ul className="divide-y divide-line/5">
          {upcoming.map((p) => (
            <PickRow key={`${p.id}-${p.player}-${p.market}`} p={p} />
          ))}
        </ul>
      ) : (
        <p className="px-4 py-3 text-sm text-faint">
          {q.isLoading ? "Loading…" : "No picks on the posted lines right now."}
        </p>
      )}

      <div className="overflow-x-auto border-t border-line/10">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left font-mono text-[10px] uppercase tracking-wider text-faint">
              <th className="px-4 py-2 font-normal">1 unit each</th>
              <th className="px-2 py-2 text-right font-normal">Live</th>
              <th className="px-4 py-2 text-right font-normal">Backtest</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line/5">
            {([2, 1] as const).map((s) => {
              const r = modelPropsRecord(bets.filter((p) => p.stars === s));
              const [n, hit, roi] = MODEL_PROPS_BACKTEST[s];
              return (
                <tr key={s}>
                  <td className="px-4 py-2 text-[13px] leading-snug">
                    <span className="font-mono text-acc">{starsOf(s)}</span>{" "}
                    <span className="text-mute">edge {s === 2 ? "3+" : "1 to 3"}</span>
                  </td>
                  <td className="whitespace-nowrap px-2 py-2 text-right font-mono text-[11px]">
                    {recordText(r) === "No results yet" ? (
                      <span className="text-faint">—</span>
                    ) : (
                      recordText(r)
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2 text-right font-mono text-[11px] text-mute">
                    {hit.toFixed(1)}% · {signed(roi)}%
                    <span className="block text-faint">{n.toLocaleString("en-US")} bets</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="space-y-2 border-t border-line/10 px-4 py-3 text-sm text-mute">
        <p>
          Rebound and block unders, saved at the DraftKings line and price when each first
          qualified. Stars show the size of the edge; every bet is 1 unit. Bet early: the edge was
          gone by the last hour before tip.
        </p>
        <p className="text-[11px] text-faint">
          The backtest covers 2023-24 to now at opening lines and uses only what was known before
          each game. Expect less live. Assist unders are tracked, not bet: {recordText(tracked)}.
        </p>
      </div>

      {graded.length ? (
        <div className="border-t border-line/10">
          <p className="label-mono px-4 pt-3">Results</p>
          <ul className="divide-y divide-line/5">
            {shown.map((p) => (
              <PickRow key={`${p.id}-${p.player}-${p.market}`} p={p} />
            ))}
          </ul>
          {graded.length > 6 ? (
            <button
              type="button"
              onClick={() => setAll((v) => !v)}
              className="block w-full border-t border-line/10 px-4 py-2.5 text-center font-mono text-[11px] uppercase tracking-wider text-acc hover:bg-line/5"
            >
              {all ? "Show latest 6" : `Show all ${graded.length}`}
            </button>
          ) : null}
        </div>
      ) : null}
    </Panel>
  );
}
