import { createFileRoute } from "@tanstack/react-router";
import { PlayerRanks } from "@/components/shared/PlayerRanks";
import { TeamIcon } from "@/components/shared/TeamText";
import { collegeLogo } from "@/lib/shared/college-logos";

export const Route = createFileRoute("/wcbb/players/")({
  head: () => ({
    meta: [
      { title: "Players — GamblingWCBB" },
      {
        name: "description",
        content:
          "Every women's college basketball player graded and ranked, overall and by position, with this season and past seasons.",
      },
    ],
  }),
  component: WcbbPlayersPage,
});

function WcbbPlayersPage() {
  return (
    <PlayerRanks
      league="wcbb"
      eyebrow="Women's college basketball"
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
    />
  );
}
