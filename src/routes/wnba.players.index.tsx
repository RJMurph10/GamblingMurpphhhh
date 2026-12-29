import { createFileRoute, Link } from "@tanstack/react-router";
import { PlayerRanks } from "@/components/shared/PlayerRanks";
import { AbbrLogo } from "@/components/shared/TeamText";

export const Route = createFileRoute("/wnba/players/")({
  head: () => ({
    meta: [
      { title: "Players — GamblingWNBA" },
      {
        name: "description",
        content:
          "Every WNBA player graded and ranked, overall and by position, with this season and past seasons.",
      },
    ],
  }),
  component: WnbaPlayersPage,
});

function WnbaPlayersPage() {
  return (
    <PlayerRanks
      league="wnba"
      eyebrow="Women's National Basketball Association"
      logo={(p) => <AbbrLogo league="wnba" abbr={p.team} className="size-6" />}
      link={(p, name) =>
        p.id ? (
          <Link to="/wnba/players/$playerId" params={{ playerId: p.id }} className="hover:text-acc">
            {name}
          </Link>
        ) : (
          name
        )
      }
    />
  );
}
