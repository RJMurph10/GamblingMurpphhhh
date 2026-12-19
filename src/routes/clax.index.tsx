import { useMemo } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { PageTitle, Panel, StatCard } from "@/components/shared/booth";
import { ClaxResults, ClaxUpcoming } from "@/components/clax/ClaxTables";
import { CLAX_FIRST_LINES_SEASON, claxPulse, claxSeasonOf } from "@/lib/clax/clax";
import { useClaxSeason } from "@/lib/clax/use-clax";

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
  const season = claxSeasonOf();
  const { data, isLoading } = useClaxSeason(season);
  const games = data.games;
  const live = useMemo(() => games.filter((g) => g.status === "live"), [games]);
  const recent = useMemo(
    () =>
      games
        .filter((g) => g.status === "final")
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 12),
    [games],
  );
  const pulse = useMemo(() => claxPulse(games), [games]);
  const first = games.find((g) => g.status === "scheduled");
  const preseason = !pulse.finals;
  return (
    <>
      <PageTitle eyebrow={`Home dashboard · ${season} D-I season`} title="Season pulse" />
      {preseason ? (
        <Panel className="mb-6">
          <p className="font-mono text-xs text-mute">
            {isLoading
              ? "Loading the season…"
              : first
                ? `The ${season} season opens ${new Date(first.date).toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" })}. Games and lines show here as they're posted.`
                : `The ${season} season starts in February; ESPN hasn't posted the schedule yet.`}
          </p>
        </Panel>
      ) : (
        <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard
            label="Games played"
            value={String(pulse.finals)}
            note="Division I, this season"
          />
          <StatCard
            label="Goals per game"
            value={pulse.goalsPerGame == null ? "—" : pulse.goalsPerGame.toFixed(1)}
            note="both teams"
          />
          <StatCard
            label="Moneyline favorites"
            value={pct(pulse.favWin)}
            unit="%"
            note={
              pulse.favWin
                ? `${pulse.favWin.w}-${pulse.favWin.n - pulse.favWin.w} straight up`
                : "no lines yet"
            }
          />
          <StatCard
            label="Favorites ATS · overs"
            value={pct(pulse.favAts)}
            unit="%"
            note={
              pulse.favAts
                ? `${pulse.favAts.w}-${pulse.favAts.n - pulse.favAts.w} ATS · overs ${pct(pulse.overs)}%`
                : "no lines yet"
            }
          />
        </div>
      )}
      <div className="space-y-6">
        {live.length ? <ClaxResults title="Live games" games={live} emptyText="" /> : null}
        <ClaxUpcoming
          games={games}
          emptyText={isLoading ? "Loading…" : "No games in the next week."}
        />
        <ClaxResults
          title="Recent games"
          games={recent}
          emptyText={isLoading ? "Loading…" : "No finished games yet this season."}
        />
        <p className="font-mono text-[10px] leading-relaxed text-faint">
          Schedules, scores and ranks from ESPN. Lines from ESPN where it posts them, else the saved
          lines
          {data.linesUpdated
            ? ` (updated ${new Date(data.linesUpdated).toLocaleDateString()})`
            : ""}
          ; books posted full-season college lacrosse lines from {CLAX_FIRST_LINES_SEASON} on.
        </p>
      </div>
    </>
  );
}
