import { createFileRoute, Link } from "@tanstack/react-router";
import { PlayerRanks } from "@/components/shared/PlayerRanks";
import { NllCodeLogo } from "@/components/nll/NllPlayerBits";
import { useNllAllTeams } from "@/lib/nll/use-nll";

export const Route = createFileRoute("/nll/players/")({
  head: () => ({
    meta: [
      { title: "Players — GamblingNLL" },
      {
        name: "description",
        content:
          "Every NLL player graded and ranked, overall and by position, with this season and past seasons.",
      },
    ],
  }),
  component: NllPlayersPage,
});

function NllPlayersPage() {
  // logos from every season ESPN lists, so moved or folded teams keep theirs
  const teams = useNllAllTeams();
  return (
    <PlayerRanks
      league="nll"
      eyebrow="National Lacrosse League"
      logo={(p) => <NllCodeLogo teams={teams} code={p.team} className="size-6" />}
      link={(p, name) =>
        p.id ? (
          <Link to="/nll/players/$playerId" params={{ playerId: p.id }} className="hover:text-acc">
            {name}
          </Link>
        ) : (
          name
        )
      }
    />
  );
}
