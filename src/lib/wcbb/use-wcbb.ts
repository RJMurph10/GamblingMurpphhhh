/** Women's college basketball data hooks for the /wcbb pages. */
import { rememberLogos } from "@/lib/shared/team-logos";
import { gamePollMs } from "@/lib/shared/live-sync";
import type { WcbbGameDetail } from "./wcbb";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { withPollRanks } from "@/lib/shared/college-polls";
import { getWcbbGameDetail, getWcbbFinalRank, getWcbbOut, getWcbbPastTeamSeason, getWcbbPolls, getWcbbRankings, getWcbbTeamSchedule, getWcbbRoster, getWcbbSchedule } from "./wcbb.functions";
import type { WcbbConference, WcbbGame, WcbbSchedule, WcbbTeamRef } from "./wcbb";
import { withOut } from "./wcbb-out";
import { runWcbbModel, type WcbbModelRow } from "./wcbb-model";

const EMPTY: WcbbSchedule = { season: "", games: [], teams: [], conferences: [], updated: null };

/** The season's games, teams and conferences (refreshed every 15 seconds while a game is live). */
export function useWcbbSchedule(refetchMs: number | false = 60_000) {
  const query = useQuery({
    queryKey: ["wcbb-schedule"],
    queryFn: () => getWcbbSchedule(),
    refetchInterval: (q) =>
      refetchMs === false
        ? false
        : (q.state.data as WcbbSchedule | undefined)?.games?.some((g) => g.status === "live")
          ? Math.min(refetchMs, 15_000)
          : refetchMs,
    staleTime: 20_000,
    retry: 1,
  });
  const data: WcbbSchedule = query.data ?? EMPTY;
  const rankings = useWcbbRankings();
  const polls = useWcbbPolls(data.season);
  const out = useQuery({ queryKey: ["wcbb-out"], queryFn: () => getWcbbOut(), staleTime: 30 * 60_000, retry: 1 });
  // AP ranks on every game: the poll of the week a finished game was played, and the live poll for
  // games not yet final (so a new poll shows at once and a team that drops out loses its number)
  const games: WcbbGame[] = useMemo(
    () => withOut(withPollRanks(data.games, polls.data, rankings.data), out.data),
    [data.games, polls.data, rankings.data, out.data],
  );
  useMemo(() => rememberLogos("wcbb", games), [games]);
  const teams = useMemo(() => new Map<string, WcbbTeamRef>(data.teams.map((t) => [t.id, t])), [data.teams]);
  const conferences = useMemo(
    () => new Map<string, WcbbConference>(data.conferences.map((c) => [c.id, c])),
    [data.conferences],
  );
  return { ...query, isLoading: query.isLoading || out.isLoading, season: data.season, games, teams, conferences, updated: data.updated, rankings: rankings.data ?? {} };
}

export function useWcbbRankings() {
  return useQuery({
    queryKey: ["wcbb-rankings"],
    queryFn: () => getWcbbRankings(),
    staleTime: 5 * 60_000,
    // the poll comes out weekly: check every 10 minutes so a new one shows without a reload
    refetchInterval: 10 * 60_000,
  });
}

/** Model rows for the season (every finished game predicted from earlier games only). */
export function useWcbbModel(games: WcbbGame[]): WcbbModelRow[] {
  return useMemo(() => runWcbbModel(games), [games]);
}

/** Box score and play-by-play for one game (refreshed every few seconds while it's live). */
export function useWcbbGameDetail(gameId: string) {
  return useQuery({
    queryKey: ["wcbb-game", gameId],
    queryFn: () => getWcbbGameDetail({ data: { gameId } }),
    refetchInterval: (q) => gamePollMs((q.state.data as WcbbGameDetail | undefined)?.game),
    staleTime: 2_000,
    retry: 1,
  });
}

export function useWcbbRoster(teamId: string) {
  return useQuery({
    queryKey: ["wcbb-roster", teamId],
    queryFn: () => getWcbbRoster({ data: { teamId } }),
    staleTime: 60 * 60_000,
    retry: 1,
  });
}

/** Every AP poll of a season ("2026-27"), for the rank each team had when a game was played. */
export function useWcbbPolls(label: string, past = false) {
  return useQuery({
    queryKey: ["wcbb-polls", label],
    queryFn: () => getWcbbPolls({ data: { label, past } }),
    enabled: /^\d{4}-\d{2}$/.test(label),
    staleTime: past ? Infinity : 60 * 60_000,
    // this season: a new week's poll joins within the hour (the newest also comes from the live poll)
    refetchInterval: past ? false : 60 * 60_000,
    retry: 1,
  });
}

/** One team's games in a past season, with that season's weekly AP ranks on them. */
export function useWcbbPastTeamSeason(label: string, teamId: string, enabled: boolean) {
  const games = useQuery({
    queryKey: ["wcbb-past-team", label, teamId],
    queryFn: () => getWcbbPastTeamSeason({ data: { label, teamId } }),
    enabled,
    staleTime: Infinity,
    retry: 1,
  });
  const polls = useWcbbPolls(enabled ? label : "", true);
  const ranked = useMemo(
    () => withPollRanks(((games.data ?? []) as unknown as WcbbGame[]), polls.data, undefined),
    [games.data, polls.data],
  );
  // the team's rank in that season's final poll (after the national championship), for the header
  const finalRank = useQuery({
    queryKey: ["wcbb-final-rank", label, teamId],
    queryFn: () => getWcbbFinalRank({ data: { label, teamId } }),
    enabled,
    staleTime: Infinity,
    retry: 1,
  });
  return { games: ranked, isLoading: games.isLoading, finalRank: finalRank.data ?? undefined };
}

/** A team's whole season from ESPN (every game to come, not just the next week's). */
export function useWcbbTeamSchedule(teamId: string, enabled = true) {
  return useQuery({
    queryKey: ["wcbb-team-schedule", teamId],
    queryFn: () => getWcbbTeamSchedule({ data: { teamId } }),
    enabled: enabled && /^\d+$/.test(teamId),
    staleTime: 10 * 60_000,
    retry: 1,
  });
}
