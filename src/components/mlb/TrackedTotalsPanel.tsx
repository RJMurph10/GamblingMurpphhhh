/** The second MLB totals model: tracked beside the ★ unders, no star until it proves itself live. */
import { BookedPrice } from "@/components/shared/WhereToBet";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Panel, PanelHeader } from "@/components/shared/booth";
import { MatchupText } from "@/components/shared/TeamText";
import { getTrackedTotals } from "@/lib/mlb/open-totals.functions";
import { trackedRecord, type TrackedTotal } from "@/lib/mlb/open-totals";

const signed = (n: number) => `${n < 0 ? "−" : "+"}${Math.abs(n).toFixed(1)}`;
const odds = (p: number) => (p > 0 ? `+${p}` : `−${-p}`);
const when = (iso: string) =>
  new Date(iso).toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

/** Backtest by season at DraftKings openers (research/mlb/opening_totals). */
const PAST: [string, number, number, number][] = [
  ["2022", 562, 484, 30.6],
  ["2023", 502, 431, 27.9],
  ["2024", 299, 233, 40.9],
  ["2025, to August", 241, 197, 22],
  ["2026", 289, 254, 10.2],
];

function Row({ p }: { p: TrackedTotal }) {
  const color =
    p.result === "win"
      ? "text-win"
      : p.result === "loss"
        ? "text-loss"
        : p.result === "void"
          ? "text-void"
          : "text-faint";
  return (
    <li className="flex items-start gap-3 px-4 py-2.5">
      <div className="min-w-0 flex-1">
        <MatchupText league="mlb" text={p.game} className="size-5" />
        <p className="font-mono text-[10px] text-faint" suppressHydrationWarning>
          {when(p.tip)}
        </p>
      </div>
      <div className="shrink-0 text-right">
        <p className="text-sm">
          {p.side === "over" ? "Over" : "Under"} {p.line}{" "}
          <span className="font-mono text-[11px] text-mute">
            <BookedPrice books="DraftKings" price={p.price} />
          </span>
        </p>
        <p className={`font-mono text-[11px] ${color}`}>
          {p.result === "void"
            ? "Void"
            : p.score
              ? `${p.score[0] + p.score[1]} runs`
              : `Model ${p.runs}`}
        </p>
      </div>
    </li>
  );
}

export function TrackedTotalsPanel() {
  const q = useQuery({
    queryKey: ["mlb-tracked-totals"],
    queryFn: () => getTrackedTotals(),
    staleTime: 10 * 60_000,
    retry: 1,
  });
  const [all, setAll] = useState(false);
  const picks = q.data?.picks ?? [];
  const r = trackedRecord(picks);
  const played = r.wins + r.losses + r.pushes > 0;
  const next = picks.filter((p) => !p.result);
  const done = picks.filter((p) => p.result).reverse();
  return (
    <Panel padded={false}>
      <PanelHeader
        title="New totals model"
        aside={
          <span className="label-mono">
            Tracked:{" "}
            {played
              ? `${r.wins}-${r.losses}${r.pushes ? `-${r.pushes}` : ""} · ${signed(r.units)}u`
              : "no results yet"}
          </span>
        }
      />
      <p className="px-4 py-3 text-sm text-mute">
        Overs and unders at the first total we see. Teams, starters and parks are rated from past
        closing lines, then adjusted for the weather. No ★ and not in any unit count while it&apos;s
        tested live.
      </p>
      <p className="label-mono border-t border-line/10 px-4 pt-3">Picks</p>
      {next.length ? (
        <ul className="divide-y divide-line/5">
          {next.map((p) => (
            <Row key={p.id} p={p} />
          ))}
        </ul>
      ) : (
        <p className="px-4 py-3 text-sm text-faint">
          {q.isLoading ? "Loading…" : "None right now. Picks start in the regular season."}
        </p>
      )}
      {done.length ? (
        <>
          <p className="label-mono border-t border-line/10 px-4 pt-3">Results</p>
          <ul className="divide-y divide-line/5">
            {(all ? done : done.slice(0, 8)).map((p) => (
              <Row key={p.id} p={p} />
            ))}
          </ul>
          {done.length > 8 ? (
            <button
              type="button"
              onClick={() => setAll(!all)}
              className="w-full border-t border-line/10 px-4 py-3 text-sm text-mute"
            >
              {all ? "Show fewer" : `Show all ${done.length}`}
            </button>
          ) : null}
        </>
      ) : null}
      <table className="w-full border-t border-line/10 text-sm">
        <thead>
          <tr className="text-left font-mono text-[10px] uppercase tracking-wider text-faint">
            <th className="px-4 py-2 font-normal">Backtest</th>
            <th className="px-2 py-2 text-right font-normal">Record</th>
            <th className="px-4 py-2 text-right font-normal">Units</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line/5 font-mono text-[12px] tabular-nums">
          {PAST.map(([s, w, l, u]) => (
            <tr key={s}>
              <td className="px-4 py-1.5">{s}</td>
              <td className="px-2 py-1.5 text-right">
                {w}-{l}
              </td>
              <td className="px-4 py-1.5 text-right text-win">{signed(u)}u</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="px-4 py-3 text-xs text-faint">
        DraftKings opening prices, 1 unit a bet, with made-up forecast errors to copy a day-ahead
        forecast. Many versions were tested, so expect less than this. Weather data: Retrosheet
        (www.retrosheet.org).
      </p>
    </Panel>
  );
}
