import { useMemo } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { PageTitle, Panel } from "@/components/shared/booth";
import { ClaxResults, ClaxUpcoming } from "@/components/clax/ClaxTables";
import { ClaxModelPulse } from "@/components/clax/ClaxModel";
import { CLAX_FIRST_LINES_SEASON, claxSeasonOf } from "@/lib/clax/clax";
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
  const over = !started && shown.season !== current;
  return (
    <>
      <PageTitle
        eyebrow={`Home dashboard · ${shown.season} D-I season${over ? " (final)" : ""}`}
        title="Season pulse"
      />
      <ClaxModelPulse season={shown.season} />
      <p className="-mt-3 mb-6 font-mono text-[10px] uppercase tracking-wider text-faint">
        Model picks every lined game · flat 1u a pick at DraftKings&apos; price ·{" "}
        <Link to="/clax/model" className="text-acc">
          Model →
        </Link>
      </p>
      <div className="space-y-6">
        {live.length ? <ClaxResults title="Live games" games={live} emptyText="" /> : null}
        {/* like MLB: no Upcoming panel in the offseason until a week before the first game */}
        {showUpcoming(now.data.games.map((g) => ({ when: g.date, status: g.status }))) ? (
          <ClaxUpcoming
            games={now.data.games}
            emptyText={now.isLoading ? "Loading…" : "No games in the next week."}
          />
        ) : null}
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
