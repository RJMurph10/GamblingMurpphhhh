import { createFileRoute, Link } from "@tanstack/react-router";
import { PlayerRanks } from "@/components/shared/PlayerRanks";
import { AbbrLogo } from "@/components/shared/TeamText";

export const Route = createFileRoute("/nba/players/")({
  head: () => ({
    meta: [
      { title: "Players — GamblingNBA" },
      {
        name: "description",
        content:
          "Every NBA player graded and ranked, overall and by position, with this season and past seasons.",
      },
    ],
  }),
  component: NbaPlayersPage,
});

function NbaPlayersPage() {
  return (
    <PlayerRanks
      league="nba"
      eyebrow="National Basketball Association"
      logo={(p) => <AbbrLogo league="nba" abbr={p.team} className="size-6" />}
      link={(p, name) =>
        p.id ? (
          <Link to="/nba/players/$playerId" params={{ playerId: p.id }} className="hover:text-acc">
            {name}
          </Link>
        ) : (
          name
        )
      }
    />
  );
}
