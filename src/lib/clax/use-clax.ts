/** Men's college lacrosse data hooks. */
import { useQuery } from "@tanstack/react-query";
import { claxSeasonOf, type ClaxSeason } from "./clax";
import { getClaxGame, getClaxSeason } from "./clax.functions";

const EMPTY = (season: number): ClaxSeason => ({
  season,
  games: [],
  teams: [],
  linesUpdated: null,
});

/** A season's games; this season re-checks every minute (every 15 seconds while a game is on). */
export function useClaxSeason(season = claxSeasonOf()) {
  const current = season === claxSeasonOf();
  const q = useQuery({
    queryKey: ["clax-season", season],
    queryFn: () => getClaxSeason({ data: { season } }),
    staleTime: current ? 30_000 : 6 * 3_600_000,
    refetchInterval: current
      ? (query) =>
          (query.state.data as ClaxSeason | undefined)?.games.some((g) => g.status === "live")
            ? 15_000
            : 60_000
      : false,
    retry: 1,
  });
  return { ...q, data: q.data ?? EMPTY(season) };
}

/**
 * Games on the NCAA's schedule before a season counts as posted: a full Division I slate is about 550
 * games, so a few early announcements don't replace last season's pages (owner, Dec 20).
 */
const FULL_SLATE = 300;

/**
 * The season the Teams and Games pages open on: this one once its full slate is posted (or a game has
 * been played), else last season.
 */
export function useClaxShownSeason() {
  const current = claxSeasonOf();
  const now = useClaxSeason(current);
  const posted =
    now.data.games.length >= FULL_SLATE ||
    now.data.games.some((g) => g.status === "final" || g.status === "live");
  return { season: posted || now.isLoading ? current : current - 1, isLoading: now.isLoading };
}

/** One game; re-checked every 15 seconds while it's on. */
export function useClaxGame(gameId: string) {
  return useQuery({
    queryKey: ["clax-game", gameId],
    queryFn: () => getClaxGame({ data: { gameId } }),
    refetchInterval: (q) =>
      (q.state.data as { status?: string } | null)?.status === "live" ? 15_000 : false,
    staleTime: 15_000,
    retry: 1,
  });
}
