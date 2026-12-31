import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { PlayerRanks } from "@/components/shared/PlayerRanks";
import { PageTitle } from "@/components/shared/booth";
import { PllFantasy } from "@/components/pll/PllFantasy";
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
          "Every PLL player graded and ranked, overall and by position, with PLL Fantasy points by season and week.",
      },
    ],
  }),
  component: PllPlayersPage,
});

const VIEWS = [
  ["grades", "Grades"],
  ["fantasy", "Fantasy"],
] as const;

function PllPlayersPage() {
  const [view, setView] = useState<(typeof VIEWS)[number][0]>("grades");
  return (
    <>
      <PageTitle eyebrow="Premier Lacrosse League" title="Players" />
      <div role="tablist" aria-label="View" className="mb-3 grid grid-cols-2 gap-1.5">
        {VIEWS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={view === key}
            onClick={() => setView(key)}
            className={`h-10 rounded-lg border font-mono text-[11px] font-semibold uppercase tracking-wider focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-acc ${
              view === key
                ? "border-acc text-acc"
                : "border-line/15 text-mute hover:text-foreground"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      {view === "fantasy" ? <PllFantasy /> : <Grades />}
    </>
  );
}

function Grades() {
  return (
    <PlayerRanks
      league="pll"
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
