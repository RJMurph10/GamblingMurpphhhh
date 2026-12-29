import { createFileRoute, Link } from "@tanstack/react-router";
import { PlayerRanks } from "@/components/shared/PlayerRanks";
import { TeamIcon } from "@/components/shared/TeamText";
import { claxLogo } from "@/lib/clax/clax-logos";

export const Route = createFileRoute("/clax/players/")({
  head: () => ({
    meta: [
      { title: "Players — GamblingCLAX" },
      {
        name: "description",
        content:
          "Every men's college lacrosse player graded and ranked, overall and by position, with this season and past seasons.",
      },
    ],
  }),
  component: ClaxPlayersPage,
});

function ClaxPlayersPage() {
  return (
    <PlayerRanks
      league="clax"
      eyebrow="Men's college lacrosse"
      logo={(p) => (
        <TeamIcon
          team={{ abbr: p.teamName.slice(0, 4), name: p.teamName, logo: claxLogo(p.team) }}
          className="size-6"
        />
      )}
      link={(p, name, season) => {
        const [teamId, player] = p.id.split("/");
        return (
          <Link
            to="/clax/players/$teamId/$player"
            params={{ teamId, player }}
            search={{ season: Number(season) }}
            className="hover:text-acc"
          >
            {name}
          </Link>
        );
      }}
    />
  );
}
