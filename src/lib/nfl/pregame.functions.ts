import { createServerFn } from "@tanstack/react-start";
import { fetchNflHistory } from "./nfl-history.server";
import { rateTeams, type PregameLine, type PregameRatings } from "./pregame-model";

export interface NflPregameData {
  season: number;
  /** Upcoming games with a posted line, by ESPN game id (nflverse carries the id). */
  lines: Record<string, PregameLine>;
  /** Team ratings from every finished game's closing lines, for games with no line yet. */
  ratings: PregameRatings;
}

/**
 * Upcoming NFL lines and team ratings for the Markets tab's pregame model, from nflverse's free
 * games file (read hourly with the rest of the NFL history), not ESPN.
 */
export const getNflPregame = createServerFn({ method: "GET" }).handler(
  async (): Promise<NflPregameData> => {
    const h = await fetchNflHistory();
    const lines: Record<string, PregameLine> = {};
    for (const l of h.upcomingLines ?? []) lines[String(l.espnId)] = l;
    const ratings = rateTeams(
      h.games.map((g) => ({
        season: g.season,
        week: g.week,
        home: g.home,
        away: g.away,
        neutral: g.neutral,
        homeFavoredBy: g.homeFavoredBy,
        total: g.total,
      })),
    );
    return { season: h.currentSeason, lines, ratings };
  },
);
