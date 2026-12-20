import { useMemo } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { PageTitle, Panel, StatCard } from "@/components/shared/booth";
import { ClaxResults, ClaxUpcoming } from "@/components/clax/ClaxTables";
import { ClaxModelPulse, ClaxModelRecord } from "@/components/clax/ClaxModel";
import { CLAX_FIRST_LINES_SEASON, claxPulse, claxSeasonOf } from "@/lib/clax/clax";
import { useClaxSeason } from "@/lib/clax/use-clax";
import { showUpcoming } from "@/lib/shared/season-window";

export const Route = createFileRoute("/clax/")({
  head: () => ({
    meta: [
      { title: "Season Pulse — GamblingCLAX dashboard" },
      {
        name: "description",
        content:
          "Men's college lacrosse (D-I) dashboard: live, upcoming and recent games with spreads and totals, and how favorites and totals are doing this season.",
      },
    ],
  }),
  component: ClaxDashboard,
});

const pct = (r: { n: number; w: number } | null) => (r ? `${Math.round((100 * r.w) / r.n)}` : "—");

function ClaxDashboard() {
  const current = claxSeasonOf();
  const now = useClaxSeason(current);
  const last = useClaxSeason(current - 1);
  // before this season's first game, the dashboard shows last season's (final) pulse and games, like the
  // other sports in their off-season; upcoming games still come from this season
  const started = now.data.games.some((g) => g.status === "final" || g.status === "live");
  const shown = started || now.isLoading ? now.data : last.data;
  const isLoading = now.isLoading || (!started && last.isLoading);
  const games = shown.games;
  const live = useMemo(() => now.data.games.filter((g) => g.status === "live"), [now.data.games]);
  const recent = useMemo(
    () =>
      games
        .filter((g) => g.status === "final")
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 12),
    [games],
  );
  const pulse = useMemo(() => claxPulse(games), [games]);
  const over = !started && shown.season !== current;
  return (
    <>
      <PageTitle
        eyebrow={`Home dashboard · ${shown.season} D-I season${over ? " (final)" : ""}`}
        title="Season pulse"
      />
      <ClaxModelPulse season={shown.season} />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Moneyline favorites"
          value={pct(pulse.favWin)}
          unit={pulse.favWin ? "%" : undefined}
          note={
            pulse.favWin
              ? `${pulse.favWin.w}-${pulse.favWin.n - pulse.favWin.w} straight up`
              : "no lines saved"
          }
        />
        <StatCard
          label="Favorites ATS · overs"
          value={pct(pulse.favAts)}
          unit={pulse.favAts ? "%" : undefined}
          note={
            pulse.favAts
              ? `${pulse.favAts.w}-${pulse.favAts.n - pulse.favAts.w} ATS · overs ${pct(pulse.overs)}%`
              : "no lines saved"
          }
        />
        <StatCard
          label="Games played"
          value={pulse.finals ? String(pulse.finals) : "—"}
          note={`Division I, ${shown.season}`}
        />
        <StatCard
          label="Goals per game"
          value={pulse.goalsPerGame == null ? "—" : pulse.goalsPerGame.toFixed(1)}
          note="both teams"
        />
      </div>
      <div className="space-y-6">
        {live.length ? <ClaxResults title="Live games" games={live} emptyText="" /> : null}
        {/* like MLB: no Upcoming panel in the offseason until a week before the first game */}
        {showUpcoming(now.data.games.map((g) => ({ when: g.date, status: g.status }))) ? (
          <ClaxUpcoming
            games={now.data.games}
            emptyText={now.isLoading ? "Loading…" : "No games in the next week."}
          />
        ) : null}
        <ClaxModelRecord />
        <ClaxResults
          title={over ? `Recent games · ${shown.season} season` : "Recent games"}
          games={recent}
          emptyText={isLoading ? "Loading…" : "No finished games yet."}
        />
        <p className="font-mono text-[10px] leading-relaxed text-faint">
          Schedules and scores from the NCAA&apos;s scoreboard; lines are the saved lines
          {shown.linesUpdated
            ? ` (updated ${new Date(shown.linesUpdated).toLocaleDateString()})`
            : ""}
          ; books posted full-season college lacrosse lines from {CLAX_FIRST_LINES_SEASON} on.
        </p>
      </div>
    </>
  );
}
