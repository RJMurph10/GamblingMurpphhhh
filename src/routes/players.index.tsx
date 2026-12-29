import { createFileRoute, Link } from "@tanstack/react-router";
import { PlayerRanks } from "@/components/shared/PlayerRanks";
import { AbbrLogo } from "@/components/shared/TeamText";

export const Route = createFileRoute("/players/")({
  head: () => ({
    meta: [
      { title: "Players — GamblingNFL" },
      {
        name: "description",
        content:
          "Every NFL player graded and ranked, overall and by position, with this season and past seasons.",
      },
    ],
  }),
  component: PlayersPage,
});

function PlayersPage() {
  return (
    <PlayerRanks
      league="nfl"
      eyebrow="National Football League"
      logo={(p) => <AbbrLogo league="nfl" abbr={p.team} className="size-6" />}
      link={(p, name) =>
        p.id ? (
          <Link to="/players/$playerId" params={{ playerId: p.id }} className="hover:text-acc">
            {name}
          </Link>
        ) : (
          name
        )
      }
    />
  );
}
