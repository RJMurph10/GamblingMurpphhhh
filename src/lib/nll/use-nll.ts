import { useQueries, useQuery } from "@tanstack/react-query";
import {
  getNllGameMedia,
  getNllLines,
  getNllMatch,
  getNllNews,
  getNllPlayer,
  getNllPlayers,
  getNllSeason,
  getNllStandingsFeed,
} from "./nll.functions";
import { nllSeasonOf, type NllTeam } from "./nll";

/** Seasons offered in the pickers (start years): ESPN has NLL games from 2024-25 (none for 2023-24). */
export const NLL_SEASONS = Array.from({ length: nllSeasonOf() - 2023 }, (_, i) => 2024 + i);

export const useNllSeason = (season: number) =>
  useQuery({
    queryKey: ["nll-season", season],
    queryFn: () => getNllSeason({ data: { season } }),
    staleTime: 5 * 60_000,
    // every 15 s while a game is on (or about to start), else every 10 minutes
    refetchInterval: (q) => {
      const now = Date.now();
      const on = q.state.data?.games.some((g) => {
        const t = Date.parse(g.date);
        return (
          g.status === "live" ||
          (g.status === "scheduled" && t - 20 * 60_000 <= now && now - t <= 6 * 3600_000)
        );
      });
      return on ? 15_000 : 10 * 60_000;
    },
    retry: 1,
  });

export const useNllLines = (season: number) =>
  useQuery({
    queryKey: ["nll-lines", season],
    queryFn: () => getNllLines({ data: { season } }),
    staleTime: 5 * 60_000,
    refetchInterval: 10 * 60_000,
    retry: 1,
  });

export const useNllNews = () =>
  useQuery({
    queryKey: ["nll-news"],
    queryFn: () => getNllNews(),
    staleTime: 15 * 60_000,
    retry: 1,
  });

export const useNllGameMedia = (gameId: string, enabled: boolean) =>
  useQuery({
    queryKey: ["nll-media", gameId],
    queryFn: () => getNllGameMedia({ data: { gameId } }),
    staleTime: 10 * 60_000,
    enabled,
    retry: 1,
  });

/** A game's full record from the NLL feed; refreshes every 15 s while the game is live. */
export const useNllMatch = (season: number, gameId: string, status: string | undefined) =>
  useQuery({
    queryKey: ["nll-match", gameId],
    queryFn: () => getNllMatch({ data: { season, gameId } }),
    staleTime: status === "final" ? 30 * 60_000 : 10_000,
    refetchInterval: status === "live" ? 15_000 : status === "scheduled" ? 5 * 60_000 : false,
    // a scheduled game is asked too: the feed can post lineups before faceoff
    enabled: Boolean(status),
    retry: 1,
  });

/** A season's players (totals, bios, photos) from the daily player file. */
export const useNllPlayers = (season: number) =>
  useQuery({
    queryKey: ["nll-players", season],
    queryFn: () => getNllPlayers({ data: { season } }),
    staleTime: 15 * 60_000,
  });

/** One player's seasons and game logs. */
export const useNllPlayer = (id: number) =>
  useQuery({
    queryKey: ["nll-player", id],
    queryFn: () => getNllPlayer({ data: { id } }),
    staleTime: 15 * 60_000,
    enabled: id > 0,
  });

/** Clinch marks from the league's own standings, by feed team code. */
export const useNllClinch = (season: number) =>
  useQuery({
    queryKey: ["nll-clinch", season],
    queryFn: () => getNllStandingsFeed({ data: { season } }),
    staleTime: 10 * 60_000,
    retry: 1,
  });

/**
 * Every team ESPN has listed in any season, newest first, so a player page can show the logo of a team
 * that's since moved or folded (Philadelphia, Ottawa). Shares the season queries the other pages use.
 */
export function useNllAllTeams(): NllTeam[] {
  const qs = useQueries({
    queries: NLL_SEASONS.map((season) => ({
      queryKey: ["nll-season", season],
      queryFn: () => getNllSeason({ data: { season } }),
      staleTime: 5 * 60_000,
    })),
  });
  const seen = new Map<string, NllTeam>();
  for (const q of [...qs].reverse())
    for (const t of q.data?.teams ?? [])
      if (!seen.has(t.abbr.toUpperCase())) seen.set(t.abbr.toUpperCase(), t);
  return [...seen.values()];
}
