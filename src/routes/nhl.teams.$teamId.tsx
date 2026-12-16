import { useMemo } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { PageTitle } from "@/components/shared/booth";
import { NhlEmpty } from "@/components/nhl/NhlBits";
import { NhlTeamDetail } from "@/components/nhl/NhlTeamDetail";
import { buildStandings } from "@/lib/nhl/nhl";
import { useNhlSchedule } from "@/lib/nhl/use-nhl";

export const Route = createFileRoute("/nhl/teams/$teamId")({
  head: () => ({
    meta: [
      { title: "Team — GamblingNHL" },
      {
        name: "description",
        content: "NHL team page: record against the puck line and totals, schedule with lines, team and player stats, roster.",
      },
    ],
  }),
  component: NhlTeamPage,
});

function NhlTeamPage() {
  const { teamId } = Route.useParams();
  const { games, isLoading } = useNhlSchedule(60_000);
  const standings = useMemo(() => buildStandings(games), [games]);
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
        <PageTitle eyebrow="NHL" title="Team" />
        <NhlEmpty>
          {isLoading ? "Loading team…" : "That team wasn't found."}{" "}
          <Link to="/nhl/teams" className="text-acc">
            All teams →
          </Link>
        </NhlEmpty>
      </>
    );
  }
  return <NhlTeamDetail key={team.id} team={team} games={games} standings={standings} loading={isLoading} />;
}
