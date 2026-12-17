import { createFileRoute, Link } from "@tanstack/react-router";
import { PageTitle } from "@/components/shared/booth";
import { WnbaEmpty } from "@/components/wnba/WnbaBits";
import { WnbaTeamDetail } from "@/components/wnba/WnbaTeamDetail";
import { useWnbaSchedule } from "@/lib/wnba/use-wnba";

export const Route = createFileRoute("/wnba/teams/$teamId")({
  head: () => ({
    meta: [
      { title: "Team — GamblingWNBA" },
      {
        name: "description",
        content:
          "WNBA team page: record against the spread and totals, schedule with closing lines back to 2021, team stats and roster.",
      },
    ],
  }),
  component: WnbaTeamPage,
});

function WnbaTeamPage() {
  const { teamId } = Route.useParams();
  const { games, teams, conferences, isLoading } = useWnbaSchedule(60_000);
  const team = teams.get(teamId);
  if (!team) {
    return (
      <>
        <PageTitle eyebrow="WNBA" title="Team" />
        <WnbaEmpty>
          {isLoading ? "Loading team…" : "That team wasn't found."}{" "}
          <Link to="/wnba/teams" className="text-acc">
            All teams →
          </Link>
        </WnbaEmpty>
      </>
    );
  }
  return (
    <WnbaTeamDetail
      key={team.id}
      team={team}
      games={games}
      teams={[...teams.values()]}
      conferences={conferences}
      loading={isLoading}
    />
  );
}
