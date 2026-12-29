import { createFileRoute, Link } from "@tanstack/react-router";
import { PlayerRanks } from "@/components/shared/PlayerRanks";
import { TeamIcon } from "@/components/shared/TeamText";
import { collegeLogo } from "@/lib/shared/college-logos";

export const Route = createFileRoute("/cfb/players/")({
  head: () => ({
    meta: [
      { title: "Players — GamblingCFB" },
      {
        name: "description",
        content:
          "Every college football player graded and ranked, overall and by position, with this season and past seasons.",
      },
    ],
  }),
  component: CfbPlayersPage,
});

function CfbPlayersPage() {
  return (
    <PlayerRanks
      league="cfb"
      eyebrow="College football"
      logo={(p) => (
        <TeamIcon
          team={{
            abbr: p.teamName.slice(0, 4),
            name: p.teamName,
            logo: collegeLogo(`https://a.espncdn.com/i/teamlogos/ncaa/500/${p.team}.png`),
          }}
          className="size-6"
        />
      )}
      link={(p, name) =>
        p.id ? (
          <Link to="/cfb/players/$playerId" params={{ playerId: p.id }} className="hover:text-acc">
            {name}
          </Link>
        ) : (
          name
        )
      }
    />
  );
}
