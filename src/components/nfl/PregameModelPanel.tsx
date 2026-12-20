/**
 * The Markets tab's pregame model for upcoming NFL games: who wins (no-vig moneyline), and how
 * likely every final margin and total is around the spread and the total, from free nflverse data
 * (src/lib/nfl/pregame-model.ts). Replaces ESPN's Matchup Predictor on NFL games.
 */
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Game } from "@/data/shared/games";
import { teamLogo, type Team } from "@/data/shared/teams";
import { TeamLogo } from "@/components/shared/booth";
import { PregameMarketsPanel, type PregameNotes } from "@/components/shared/PregameMarketsPanel";
import { getNflPregame } from "@/lib/nfl/pregame.functions";
import { pregameView, projectLines, type OutcomeTables } from "@/lib/nfl/pregame-model";

const NOTES: PregameNotes = {
  moneyline:
    "Win chance is the betting market's moneyline with the bookmaker's margin taken out. On 2,655 games (2017–2026) it picked 67.0% of winners; ESPN's Matchup Predictor picked 64.3%, and the market was more accurate in 9 of 10 seasons.",
  projected:
    "No line is posted yet (lines appear about 10 days out), so the win chance comes from our projected spread, built from every team's past closing lines. It updates to the market price once the line posts.",
  spreadOnly:
    "No moneyline is posted, so the win chance comes from the spread and how often teams at that spread have won.",
  projectedLine:
    "No line is posted yet, so this uses our projected line from every team's past closing lines.",
  outcomes: (kind) =>
    `Each bar is the chance of that exact final ${kind === "margin" ? "margin" : "total"}, from 4,363 games (2010–2025) with a similar line, keeping how often games land on key numbers (${kind === "margin" ? "3, 7, 10" : "41, 44, 37"}). The two sides of the posted line are set to 50/50: nothing we tested beat the market there. The value is in pushes and alternate lines.`,
};

export function PregameModelPanel({ game, away, home }: { game: Game; away: Team; home: Team }) {
  const data = useQuery({
    queryKey: ["nfl-pregame"],
    queryFn: () => getNflPregame(),
    staleTime: 15 * 60_000,
    retry: 1,
  });
  const tables = useQuery({
    queryKey: ["nfl-pregame-tables"],
    queryFn: async () =>
      (await import("@/data/nfl/pregame-outcomes.json")).default as unknown as OutcomeTables,
    staleTime: Infinity,
  });
  const view = useMemo(() => {
    if (!data.data || !tables.data) return null;
    const espnId = game.id.replace(/^\D+-/, "");
    const posted = data.data.lines[espnId];
    const projected = projectLines(
      data.data.ratings,
      home.abbr,
      away.abbr,
      posted?.neutral ?? game.neutralSite ?? false,
    );
    return pregameView(tables.data, posted, projected);
  }, [data.data, tables.data, game.id, game.neutralSite, home.abbr, away.abbr]);

  const side = (t: Team) => ({
    abbr: t.abbr,
    color: t.color,
    logoUrl: teamLogo(t),
    logo: <TeamLogo team={t} className="size-12 sm:size-16" />,
  });
  const loading = data.isLoading || tables.isLoading;

  return (
    <PregameMarketsPanel
      view={view}
      loading={loading}
      away={side(away)}
      home={side(home)}
      notes={NOTES}
    />
  );
}
