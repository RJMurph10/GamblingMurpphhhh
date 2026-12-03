import { createFileRoute } from "@tanstack/react-router";
import { PlayerDetail } from "@/components/shared/PlayerDetail";

export const Route = createFileRoute("/players/$playerId")({
  head: () => ({
    meta: [
      { title: "NFL Player Profile — GamblingNFL" },
      { name: "description", content: "NFL player biographies, season statistics, and game logs on GamblingNFL." },
      { property: "og:title", content: "NFL Player Profile — GamblingNFL" },
      { property: "og:description", content: "Explore NFL player biographies, season statistics, and game logs." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: PlayerPage,
});

function PlayerPage() {
  const { playerId } = Route.useParams();
  return <PlayerDetail playerId={playerId} league="nfl" />;
}
