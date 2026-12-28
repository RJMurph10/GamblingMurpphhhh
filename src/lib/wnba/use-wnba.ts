/** WNBA data hooks for the /wnba pages. */
import { rememberLogos } from "@/lib/shared/team-logos";
import { gamePollMs } from "@/lib/shared/live-sync";
import type { WnbaGameDetail } from "./wnba";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  getWnbaGameDetail,
  getWnbaPlayer,
  getWnbaPlayerAverages,
  getWnbaRoster,
  getWnbaSchedule,
} from "./wnba.functions";
import type { WnbaConference, WnbaGame, WnbaSchedule, WnbaTeamRef } from "./wnba";
import { atPosted } from "@/lib/shared/posted-lines";
import { usePostedPicks } from "@/lib/shared/use-posted-picks";
import { runWnbaModel, type WnbaModelRow } from "./wnba-model";

const EMPTY: WnbaSchedule = { season: "", games: [], teams: [], conferences: [], updated: null };

/** The season's games, teams and conferences (refreshed every 15 seconds while a game is live). */
export function useWnbaSchedule(refetchMs: number | false = 60_000) {
  const query = useQuery({
    queryKey: ["wnba-schedule"],
    queryFn: () => getWnbaSchedule(),
    refetchInterval: (q) =>
      refetchMs === false
        ? false
        : (q.state.data as WnbaSchedule | undefined)?.games?.some((g) => g.status === "live")
          ? Math.min(refetchMs, 15_000)
          : refetchMs,
    staleTime: 20_000,
    retry: 1,
  });
  const data: WnbaSchedule = query.data ?? EMPTY;
  const games = data.games;
  useMemo(() => rememberLogos("wnba", games), [games]);
  const teams = useMemo(
    () => new Map<string, WnbaTeamRef>(data.teams.map((t) => [t.id, t])),
    [data.teams],
  );
  const conferences = useMemo(
    () => new Map<string, WnbaConference>(data.conferences.map((c) => [c.id, c])),
    [data.conferences],
  );
  return { ...query, season: data.season, games, teams, conferences, updated: data.updated };
}

/** Model rows for the season (every finished game predicted from earlier games only). */
export function useWnbaModel(games: WnbaGame[]): WnbaModelRow[] {
  const posted = usePostedPicks("wnba");
  const rows = useMemo(() => runWnbaModel(games), [games]);
  return useMemo(() => atPosted(rows, posted, "wnba"), [rows, posted]);
}

/** Box score and play-by-play for one game (refreshed every few seconds while it's live). */
export function useWnbaGameDetail(gameId: string) {
  return useQuery({
    queryKey: ["wnba-game", gameId],
    queryFn: () => getWnbaGameDetail({ data: { gameId } }),
    refetchInterval: (q) => gamePollMs((q.state.data as WnbaGameDetail | undefined)?.game),
    staleTime: 2_000,
    retry: 1,
  });
}

export function useWnbaRoster(teamId: string) {
  return useQuery({
    queryKey: ["wnba-roster", teamId],
    queryFn: () => getWnbaRoster({ data: { teamId } }),
    staleTime: 60 * 60_000,
    retry: 1,
  });
}

/** Every player's per-game averages for one regular season (ESPN), for the team pages' Players view. */
export function useWnbaPlayerAverages(season: number) {
  return useQuery({
    queryKey: ["wnba-player-averages", season],
    queryFn: () => getWnbaPlayerAverages({ data: { season } }),
    staleTime: 30 * 60_000,
    retry: 1,
  });
}

/** One player's bio and a season's game log (the newest season when none is given). */
export function useWnbaPlayer(id: string, season?: number) {
  return useQuery({
    queryKey: ["wnba-player", id, season ?? "latest"],
    queryFn: () => getWnbaPlayer({ data: { id, ...(season ? { season } : {}) } }),
    staleTime: 10 * 60_000,
    retry: 1,
  });
}
