import { createFileRoute, Link } from "@tanstack/react-router";
import { PlayerRanks } from "@/components/shared/PlayerRanks";
import { PllLogo } from "@/components/pll/PllBits";
import { PLL_CLUB_IDS } from "@/lib/pll/player-stats";
import { teamOf } from "@/lib/pll/pll";
import { usePllSeason } from "@/lib/pll/use-pll";

export const Route = createFileRoute("/pll/players/")({
  head: () => ({
    meta: [
      { title: "Players — GamblingPLL" },
      {
        name: "description",
        content:
          "Every PLL player graded and ranked, overall and by position, with this season and past seasons.",
      },
    ],
  }),
  component: PllPlayersPage,
});

function PllPlayersPage() {
  return (
    <PlayerRanks
      league="pll"
      eyebrow="Premier Lacrosse League"
      logo={(p, season) => <PllSeasonLogo team={p.team} season={Number(season)} />}
      link={(p, name) =>
        p.id ? (
          <Link to="/pll/players/$playerId" params={{ playerId: p.id }} className="hover:text-acc">
            {name}
          </Link>
        ) : (
          name
        )
      }
    />
  );
}

/** The club's logo that season. */
function PllSeasonLogo({ team, season }: { team: string; season: number }) {
  const q = usePllSeason(season);
  return <PllLogo team={teamOf(q.data, PLL_CLUB_IDS[team] ?? team)} />;
}
