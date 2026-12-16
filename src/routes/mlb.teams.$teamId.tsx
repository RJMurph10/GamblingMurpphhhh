import { useMemo } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { PageTitle } from "@/components/shared/booth";
import { MlbEmpty } from "@/components/mlb/MlbBits";
import { MlbTeamDetail } from "@/components/mlb/MlbTeamDetail";
import { buildMlbStandings } from "@/lib/mlb/mlb";
import { useMlbSchedule } from "@/lib/mlb/use-mlb";

export const Route = createFileRoute("/mlb/teams/$teamId")({
  head: () => ({
    meta: [
      { title: "Team — GamblingMLB" },
      {
        name: "description",
        content:
          "MLB team page: record against the run line and totals, schedule with lines, team stats and the moneyline record.",
      },
    ],
  }),
  component: MlbTeamPage,
});

function MlbTeamPage() {
  const { teamId } = Route.useParams();
  const { games, isLoading } = useMlbSchedule(60_000);
  const standings = useMemo(() => buildMlbStandings(games), [games]);
  const team = useMemo(
    () =>
      standings.find((r) => r.teamId === teamId)?.team ??
      games.find((g) => g.home.team.id === teamId)?.home.team ??
      games.find((g) => g.away.team.id === teamId)?.away.team,
    [standings, games, teamId],
  );
  if (!team) {
    return (
      <>
        <PageTitle eyebrow="MLB" title="Team" />
        <MlbEmpty>
          {isLoading ? "Loading team…" : "That team wasn't found."}{" "}
          <Link to="/mlb/teams" className="text-acc">
            All teams →
          </Link>
        </MlbEmpty>
      </>
    );
  }
  return (
    <MlbTeamDetail
      key={team.id}
      team={team}
      games={games}
      standings={standings}
      loading={isLoading}
    />
  );
}
