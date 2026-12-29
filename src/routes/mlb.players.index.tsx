import { createFileRoute } from "@tanstack/react-router";
import { PlayerRanks } from "@/components/shared/PlayerRanks";
import { AbbrLogo } from "@/components/shared/TeamText";

export const Route = createFileRoute("/mlb/players/")({
  head: () => ({
    meta: [
      { title: "Players — GamblingMLB" },
      {
        name: "description",
        content:
          "Every MLB player graded and ranked, overall and by position, with this season and past seasons.",
      },
    ],
  }),
  component: MlbPlayersPage,
});

function MlbPlayersPage() {
  return (
    <PlayerRanks
      league="mlb"
      eyebrow="Major League Baseball"
      logo={(p) => <AbbrLogo league="mlb" abbr={p.team} className="size-6" />}
      footer={
        <p className="mt-2 text-xs leading-relaxed text-faint">
          The information used here was obtained free of charge from and is copyrighted by
          Retrosheet. Interested parties may contact Retrosheet at www.retrosheet.org.
        </p>
      }
    />
  );
}
