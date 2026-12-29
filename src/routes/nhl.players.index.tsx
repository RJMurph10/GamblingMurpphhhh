import { createFileRoute, Link } from "@tanstack/react-router";
import { PlayerRanks } from "@/components/shared/PlayerRanks";
import { useMemo } from "react";
import { AbbrLogo } from "@/components/shared/TeamText";
import { useNhlPlayerIndex } from "@/lib/nhl/use-nhl";

const key = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z]/g, "");

export const Route = createFileRoute("/nhl/players/")({
  head: () => ({
    meta: [
      { title: "Players — GamblingNHL" },
      {
        name: "description",
        content:
          "Every NHL player graded and ranked, overall and by position, with this season and past seasons.",
      },
    ],
  }),
  component: NhlPlayersPage,
});

function NhlPlayersPage() {
  // the box scores use NHL.com's ids and the player pages ESPN's, so match on the name
  const { data } = useNhlPlayerIndex();
  const ids = useMemo(() => new Map((data?.players ?? []).map((p) => [key(p.name), p.id])), [data]);
  return (
    <PlayerRanks
      league="nhl"
      eyebrow="National Hockey League"
      logo={(p) => <AbbrLogo league="nhl" abbr={p.team} className="size-6" />}
      link={(p, name) => {
        const id = ids.get(key(p.name));
        return id ? (
          <Link to="/nhl/players/$playerId" params={{ playerId: id }} className="hover:text-acc">
            {name}
          </Link>
        ) : (
          name
        );
      }}
      footer={
        <p className="mt-2 text-xs leading-relaxed text-faint">
          Box scores from sportsdataverse / fastRhockey (CC BY 4.0).
        </p>
      }
    />
  );
}
