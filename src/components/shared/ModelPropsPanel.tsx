/** A league's model props: who qualifies now, then each group's live record beside its backtest, 1 unit a bet. */
import { PropPrice } from "@/components/shared/WhereToBet";
import { MatchupText } from "@/components/shared/TeamText";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Panel, PanelHeader } from "@/components/shared/booth";
import { BookPrice } from "@/components/shared/BookLogo";
import { PropTeam } from "@/components/shared/PropTeam";
import {
  MODEL_PROPS,
  modelPropsRecord,
  modelPropStars,
  passNow,
  type ModelPropPick,
  type ModelPropsLeague,
  type ModelPropsRecord,
} from "@/lib/shared/model-props";
import { getModelProps } from "@/lib/shared/model-props.functions";

const odds = (p: number) => (p > 0 ? `+${p}` : `−${-p}`);
const signed = (n: number, digits = 1) => `${n < 0 ? "−" : "+"}${Math.abs(n).toFixed(digits)}`;
const when = (iso: string) =>
  new Date(iso).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" });
const starsOf = (n: number) => "★".repeat(n);

function recordText(r: ModelPropsRecord) {
  if (r.wins + r.losses + r.pushes === 0) return "No results yet";
  return `${r.wins}-${r.losses}${r.pushes ? `-${r.pushes}` : ""} · ${signed(r.units)}u`;
}

function PickRow({
  p,
  league,
  best,
}: {
  p: ModelPropPick;
  league: ModelPropsLeague;
  best?: [line: number, price: number, book: string];
}) {
  const color =
    p.result === "win"
      ? "text-win"
      : p.result === "loss"
        ? "text-loss"
        : p.result === "void"
          ? "text-void"
          : "text-foreground";
  return (
    <li className="flex items-start gap-3 px-4 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-sm">
          <PropTeam league={league} abbr={p.team} />
          <span className="truncate">{p.player}</span>
          {modelPropStars(league, p) ? (
            <span className="shrink-0 font-mono text-[11px] text-acc">
              {starsOf(modelPropStars(league, p))}
            </span>
          ) : null}
        </p>
        <p className="mt-0.5 text-[11px] text-mute">
          Proj {p.proj.toFixed(1)} · {Math.round(p.chance * 100)}% to win · edge{" "}
          {signed(p.edge * 100)}
        </p>
        <p className="font-mono text-[10px] text-faint">
          <MatchupText league={league} text={p.game} className="size-4" /> ·{" "}
          <span suppressHydrationWarning>{when(p.date)}</span>
        </p>
      </div>
      <div className="shrink-0 text-right">
        <p className="text-sm">
          Under {p.line}{" "}
          <span className="font-mono text-[11px] text-mute">
            <PropPrice league={league} when={p.date} bet={p} price={p.price} books="DraftKings" />
          </span>
        </p>
        <p className={`font-mono text-[11px] ${p.result ? color : "text-faint"}`}>
          {p.result === "void"
            ? "Void"
            : p.actual !== undefined
              ? `${p.market}: ${p.actual}`
              : p.market}
        </p>
        {p.result ? null : (
          <p className="font-mono text-[10px] text-faint">
            {league === "nba" ? `${p.line} or higher, to ` : "OK to "}
            {odds(p.worst)}
          </p>
        )}
        {league === "nba" && passNow(p) ? (
          <p className="font-mono text-[10px] text-loss">
            now {p.now![0]} {odds(p.now![1])} · pass
          </p>
        ) : null}
        {best && !p.result ? (
          <p className="font-mono text-[10px] text-acc">
            <BookPrice book={best[2]} size={18}>
              {best[0]} {odds(best[1])}
            </BookPrice>
          </p>
        ) : null}
      </div>
    </li>
  );
}

export function ModelPropsPanel({ league }: { league: ModelPropsLeague }) {
  const { groups, about, caution } = MODEL_PROPS[league];
  const q = useQuery({
    queryKey: ["model-props", league],
    queryFn: () => getModelProps({ data: { league } }),
    staleTime: 5 * 60_000,
    retry: 1,
  });
  const [all, setAll] = useState(false);
  const picks = q.data?.picks ?? [];
  const bets = picks.filter((p) => groups.some((g) => g.test(p)));
  const now = Date.now();
  const upcoming = bets.filter((p) => !p.result && Date.parse(p.date) > now);
  const graded = bets.filter((p) => p.result).reverse();
  const shown = all ? graded : graded.slice(0, 6);
  const tracked = modelPropsRecord(picks.filter((p) => !groups.some((g) => g.test(p))));
  return (
    <Panel padded={false}>
      <PanelHeader
        title="Model picks"
        aside={<span className="label-mono">Live: {recordText(modelPropsRecord(bets))}</span>}
      />
      {upcoming.length ? (
        <ul className="divide-y divide-line/5">
          {upcoming.map((p) => (
            <PickRow
              key={`${p.id}-${p.player}-${p.market}`}
              p={p}
              league={league}
              best={q.data?.best?.[`${p.id}|${p.player}|${p.market}`]}
            />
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
            {groups.map((g) => {
              const r = modelPropsRecord(bets.filter(g.test));
              const [hit, roi, n] = g.past;
              return (
                <tr key={g.label}>
                  <td className="px-4 py-2 text-[13px] leading-snug">
                    {g.stars ? <span className="font-mono text-acc">{g.stars} </span> : null}
                    <span className="text-mute">{g.label}</span>
                  </td>
                  <td className="whitespace-nowrap px-2 py-2 text-right font-mono text-[11px]">
                    {r.wins + r.losses + r.pushes ? (
                      recordText(r)
                    ) : (
                      <span className="text-faint">—</span>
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
        <p>{about}</p>
        <p className="text-[11px] text-faint">
          {caution}
          {league === "nba"
            ? ` Assist and rebounds + assists unders are tracked, not bet: ${recordText(tracked)}. Assist unders with a 3+ edge went 575-433 (+6.2%) in the backtest but are about even this season.`
            : ""}
        </p>
      </div>

      {graded.length ? (
        <div className="border-t border-line/10">
          <p className="label-mono px-4 pt-3">Results</p>
          <ul className="divide-y divide-line/5">
            {shown.map((p) => (
              <PickRow
                key={`${p.id}-${p.player}-${p.market}`}
                p={p}
                league={league}
                best={q.data?.best?.[`${p.id}|${p.player}|${p.market}`]}
              />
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
