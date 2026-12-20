/**
 * The Markets tab's pregame model for upcoming NBA games (src/lib/nba/pregame-model.ts): who wins
 * (no-vig moneyline, median across books), and how likely every final margin and total is around the
 * spread and the total. Replaces ESPN's Matchup Predictor on NBA games.
 */
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  PregameMarketsPanel,
  type PregameNotes,
  type PregameSide,
} from "@/components/shared/PregameMarketsPanel";
import { pregameView, type OutcomeTables } from "@/lib/shared/pregame";
import { getNbaPregame, type NbaPregameGame } from "@/lib/nba/pregame.functions";
import { projectNbaLines, sameTeam } from "@/lib/nba/pregame-model";
import type { NbaGame, NbaTeamRef } from "@/lib/nba/nba";

const NOTES: PregameNotes = {
  moneyline:
    "Win chance is the books' moneyline with the bookmaker's margin taken out (the median across books). On 5,554 games (2022-23 to 2026-27) the closing moneyline picked 68.2% of winners; ESPN's Matchup Predictor picked 67.5%, and the market was more accurate in all 5 seasons.",
  projected:
    "No line is posted yet (NBA lines usually post the day before), so the win chance comes from our projected spread, built from every team's past closing lines and back-to-backs. It updates to the market price once the line posts.",
  spreadOnly:
    "No moneyline is posted, so the win chance comes from the spread and how often teams at that spread have won.",
  projectedLine:
    "No line is posted yet, so this uses our projected line from every team's past closing lines.",
  outcomes: (kind) =>
    `Each bar is the chance of that exact final ${kind === "margin" ? "margin" : "total"}, from 5,252 games (2022-23 to 2025-26) with a similar line${kind === "margin" ? "; there are no ties, overtime decides" : ""}. The two sides of the posted line are set to 50/50: nothing we tested beat the market there. The value is in alternate lines.`,
};

const DAY = 86_400_000;

/** Whether a team played the day before this game (from the season schedule). */
function onBackToBack(schedule: NbaGame[], teamId: string, date: string): boolean {
  const t = Date.parse(date);
  return schedule.some((g) => {
    if (g.away.team.id !== teamId && g.home.team.id !== teamId) return false;
    const d = t - Date.parse(g.date);
    return d > 0 && d < 1.5 * DAY;
  });
}

/** The books' game for this matchup: both teams match and the start is within 6 hours. */
function findLines(games: NbaPregameGame[], game: NbaGame): NbaPregameGame | undefined {
  const t = Date.parse(game.date);
  return games.find(
    (g) =>
      Math.abs(Date.parse(g.commence) - t) <= 6 * 3_600_000 &&
      sameTeam(g.home, game.home.team) &&
      sameTeam(g.away, game.away.team),
  );
}

const side = (t: NbaTeamRef): PregameSide => ({
  abbr: t.abbr,
  color: t.color,
  logoUrl: t.logo,
  logo: <img src={t.logo} alt={t.abbr} className="size-12 object-contain sm:size-16" />,
});

export function NbaPregamePanel({ game, schedule }: { game: NbaGame; schedule: NbaGame[] }) {
  const data = useQuery({
    queryKey: ["nba-pregame"],
    queryFn: () => getNbaPregame(),
    staleTime: 10 * 60_000,
    retry: 1,
  });
  const tables = useQuery({
    queryKey: ["nba-pregame-tables"],
    queryFn: async () =>
      (await import("@/data/nba/pregame-outcomes.json")).default as unknown as OutcomeTables,
    staleTime: Infinity,
  });
  const view = useMemo(() => {
    if (!data.data || !tables.data) return null;
    const posted = findLines(data.data.games, game)?.lines;
    const projected = projectNbaLines(data.data.ratings, game.home.team.abbr, game.away.team.abbr, {
      homeBackToBack: onBackToBack(schedule, game.home.team.id, game.date),
      awayBackToBack: onBackToBack(schedule, game.away.team.id, game.date),
    });
    return pregameView(tables.data, posted, projected);
  }, [data.data, tables.data, game, schedule]);
  return (
    <PregameMarketsPanel
      view={view}
      loading={data.isLoading || tables.isLoading}
      away={side(game.away.team)}
      home={side(game.home.team)}
      notes={NOTES}
    />
  );
}
