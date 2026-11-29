import { useQuery } from "@tanstack/react-query";
import {
  getNllGameMedia,
  getNllLines,
  getNllMatch,
  getNllNews,
  getNllSeason,
} from "./nll.functions";
import { nllSeasonOf } from "./nll";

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
    staleTime: status === "live" ? 10_000 : 30 * 60_000,
    refetchInterval: status === "live" ? 15_000 : false,
    enabled: Boolean(status) && status !== "scheduled",
    retry: 1,
  });
