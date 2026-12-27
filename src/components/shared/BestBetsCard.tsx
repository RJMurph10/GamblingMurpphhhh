/** "Model edge · ★ best bets", the fourth card on every dashboard, and the line under the cards saying what's in it. */
import { StatCard } from "@/components/shared/booth";
import { recordText, unitsText } from "@/lib/shared/model-tabs";
import type { SeasonBest } from "@/lib/shared/season-best";

export function BestBetsCard({
  best,
  every,
  loading,
}: {
  best: SeasonBest;
  /** Units on the model's pick in every game. */
  every: number;
  loading?: boolean;
}) {
  const { all, weekAgo } = best;
  const n = all.w + all.l + all.p;
  const move = weekAgo && weekAgo.n > 0 ? Math.round((all.u - weekAgo.u) * 100) / 100 : null;
  const roi = all.n ? (100 * all.u) / all.n : 0;
  return (
    <StatCard
      label="Model edge · ★ best bets"
      value={loading ? "—" : unitsText(all.u, 2)}
      note={
        loading
          ? "Loading…"
          : [
              move === null
                ? ""
                : `${move > 0 ? "▲" : move < 0 ? "▼" : "—"} ${Math.abs(move).toFixed(2)}u wk/wk`,
              n
                ? `${recordText(all)} · ROI ${roi < 0 ? "−" : "+"}${Math.abs(roi).toFixed(1)}%`
                : "No best bets graded yet",
              `every game ${unitsText(every, 2)}`,
            ]
              .filter(Boolean)
              .join(" · ")
      }
      tone={loading || !all.u ? "mute" : all.u > 0 ? "win" : "loss"}
    />
  );
}

export function BestBetsNote({ best, loading }: { best: SeasonBest; loading?: boolean }) {
  const { lines, props, filled } = best;
  if (loading || !props.n) return null;
  return (
    <p className="mt-2 font-mono text-[10px] uppercase tracking-wider text-faint">
      ★ games {recordText(lines)}, {unitsText(lines.u)} · ★ props {recordText(props)},{" "}
      {unitsText(props.u)}
      {filled.n
        ? ` · ${filled.n === props.n ? "all" : filled.n} of the props filled in from before the rule went live (backtest, ${unitsText(filled.u)})`
        : ""}
    </p>
  );
}
