import { createServerFn } from "@tanstack/react-start";
import { cached } from "@/lib/shared/espn-core.server";
import type { PregameLines } from "@/lib/shared/pregame";
import {
  consensusLines,
  rateNbaTeams,
  type NbaBookLine,
  type NbaPregameRatings,
  type NbaRatedGame,
} from "./pregame-model";

const RAW = "https://raw.githubusercontent.com/RJMurph10/gamblingnfl";

export interface NbaPregameGame {
  /** Full team names as the books list them. */
  home: string;
  away: string;
  commence: string;
  lines: PregameLines & { books: number };
  /** When the books' lines were pulled. */
  at: string | null;
}

export interface NbaPregameData {
  games: NbaPregameGame[];
  ratings: NbaPregameRatings;
}

/** "2026-27" for a date in the 2026-27 season (seasons turn over in August). */
function seasonLabel(d: Date): string {
  const y = d.getUTCMonth() >= 7 ? d.getUTCFullYear() : d.getUTCFullYear() - 1;
  return `${y}-${String(y + 1).slice(2)}`;
}

async function json<T>(url: string): Promise<T | null> {
  try {
    const r = await fetch(url);
    return r.ok ? ((await r.json()) as T) : null;
  } catch {
    return null;
  }
}

interface SavedLine {
  season: string;
  date: string;
  note: string | null;
  neutral: boolean;
  home: string;
  away: string;
  hs: number | null;
  close: [number | null, number | null, number | null, number | null] | null;
}

/**
 * Upcoming NBA lines (every book, props-site best-lines/nba.json, from The Odds API and SportsGameOdds)
 * and team ratings from the saved closing lines (props-history nba-lines, this season and last), for the
 * Markets tab's pregame model.
 */
export const getNbaPregame = createServerFn({ method: "GET" }).handler(
  async (): Promise<NbaPregameData> =>
    cached(
      "nba-pregame",
      async () => {
        const now = new Date();
        const cur = seasonLabel(now);
        const prev = seasonLabel(new Date(now.getTime() - 365 * 86_400_000));
        const [shop, ...seasons] = await Promise.all([
          json<{
            at: string | null;
            games: {
              home: string;
              away: string;
              commence: string;
              at?: string;
              books: NbaBookLine[];
            }[];
          }>(`${RAW}/props-site/best-lines/nba.json`),
          json<SavedLine[]>(`${RAW}/props-history/nba-lines/nba-lines-${prev}.json`),
          json<SavedLine[]>(`${RAW}/props-history/nba-lines/nba-lines-${cur}.json`),
        ]);
        const rated: NbaRatedGame[] = seasons
          .flatMap((s) => s ?? [])
          .filter((g) => g.hs != null && g.close && !(g.note ?? "").includes("All-Star"))
          .map((g) => ({
            season: g.season,
            date: g.date,
            home: g.home,
            away: g.away,
            neutral: g.neutral,
            homeFavoredBy: g.close![0] == null ? null : -g.close![0],
            total:
              g.close![1] != null && g.close![1] >= 150 && g.close![1] <= 300 ? g.close![1] : null,
          }));
        const games: NbaPregameGame[] = [];
        for (const g of shop?.games ?? []) {
          const lines = consensusLines(g.books ?? []);
          if (lines)
            games.push({
              home: g.home,
              away: g.away,
              commence: g.commence,
              lines,
              at: g.at ?? shop?.at ?? null,
            });
        }
        return { games, ratings: rateNbaTeams(rated) };
      },
      15 * 60_000,
    ),
);
