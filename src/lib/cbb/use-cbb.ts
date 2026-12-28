/** Men's college basketball data hooks for the /cbb pages. */
import { rememberLogos } from "@/lib/shared/team-logos";
import { gamePollMs } from "@/lib/shared/live-sync";
import type { CbbGameDetail } from "./cbb";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { withPollRanks } from "@/lib/shared/college-polls";
import { atPosted } from "@/lib/shared/posted-lines";
import { usePostedPicks } from "@/lib/shared/use-posted-picks";
import {
  getCbbGameDetail,
  getCbbFinalRank,
  getCbbPastTeamSeason,
  getCbbPolls,
  getCbbRankings,
  getCbbTeamSchedule,
  getCbbRoster,
  getCbbSchedule,
} from "./cbb.functions";
import type { CbbConference, CbbGame, CbbSchedule, CbbTeamRef } from "./cbb";
import { runCbbModel, type CbbModelRow } from "./cbb-model";
import { parseEvent } from "./cbb-parse";

const EMPTY: CbbSchedule = { season: "", games: [], teams: [], conferences: [], updated: null };

/** The season's games, teams and conferences (refreshed every 15 seconds while a game is live). */
export function useCbbSchedule(refetchMs: number | false = 60_000) {
  const query = useQuery({
    queryKey: ["cbb-schedule"],
    queryFn: () => getCbbSchedule(),
    refetchInterval: (q) =>
      refetchMs === false
        ? false
        : (q.state.data as CbbSchedule | undefined)?.games?.some((g) => g.status === "live")
          ? Math.min(refetchMs, 15_000)
          : refetchMs,
    staleTime: 20_000,
    retry: 1,
  });
  const data: CbbSchedule = query.data ?? EMPTY;
  const rankings = useCbbRankings();
  const polls = useCbbPolls(data.season);
  // AP ranks on every game: the poll of the week a finished game was played, and the live poll for
  // games not yet final (so a new poll shows at once and a team that drops out loses its number)
  const games: CbbGame[] = useMemo(
    () => withPollRanks(data.games, polls.data, rankings.data),
    [data.games, polls.data, rankings.data],
  );
  useMemo(() => rememberLogos("cbb", games), [games]);
  const teams = useMemo(
    () => new Map<string, CbbTeamRef>(data.teams.map((t) => [t.id, t])),
    [data.teams],
  );
  const conferences = useMemo(
    () => new Map<string, CbbConference>(data.conferences.map((c) => [c.id, c])),
    [data.conferences],
  );
  return {
    ...query,
    season: data.season,
    games,
    teams,
    conferences,
    updated: data.updated,
    rankings: rankings.data ?? {},
  };
}

export function useCbbRankings() {
  return useQuery({
    queryKey: ["cbb-rankings"],
    queryFn: () => getCbbRankings(),
    staleTime: 5 * 60_000,
    // the poll comes out weekly: check every 10 minutes so a new one shows without a reload
    refetchInterval: 10 * 60_000,
  });
}

/** Model rows for the season (every finished game predicted from earlier games only), graded at the number posted. */
export function useCbbModel(games: CbbGame[]): CbbModelRow[] {
  const posted = usePostedPicks("cbb");
  const rows = useMemo(() => runCbbModel(games), [games]);
  return useMemo(() => atPosted(rows, posted, "cbb"), [rows, posted]);
}

/** Box score and play-by-play for one game (refreshed every few seconds while it's live). */
export function useCbbGameDetail(gameId: string) {
  return useQuery({
    queryKey: ["cbb-game", gameId],
    queryFn: () => getCbbGameDetail({ data: { gameId } }),
    refetchInterval: (q) => gamePollMs((q.state.data as CbbGameDetail | undefined)?.game),
    staleTime: 2_000,
    retry: 1,
  });
}

export function useCbbRoster(teamId: string) {
  return useQuery({
    queryKey: ["cbb-roster", teamId],
    queryFn: () => getCbbRoster({ data: { teamId } }),
    staleTime: 60 * 60_000,
    retry: 1,
  });
}

/**
 * Live and upcoming games straight from ESPN in the browser (today through the next week). The dashboard
 * uses this only when the site's server returns no live or upcoming games, so a server that can't reach
 * ESPN's scoreboard doesn't leave the Live and Upcoming panels empty.
 */
export function useCbbBrowserGames(enabled: boolean) {
  return useQuery({
    queryKey: ["cbb-browser-games"],
    enabled,
    staleTime: 15_000,
    refetchInterval: (q) =>
      enabled
        ? (q.state.data as CbbGame[] | undefined)?.some((g) => g.status === "live")
          ? 15_000
          : 60_000
        : false,
    retry: 1,
    queryFn: async () => {
      const pad = (n: number) => String(n).padStart(2, "0");
      const days = Array.from({ length: 8 }, (_, i) => {
        const d = new Date(Date.now() + (i - 1) * 86_400_000);
        return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`;
      });
      const lists = await Promise.all(
        days.map(async (day) => {
          try {
            const res = await fetch(
              `https://site.api.espn.com/apis/site/v2/sports/basketball/mens-college-basketball/scoreboard?dates=${day}&groups=50&limit=1000`,
            );
            if (!res.ok) return [];
            const json = await res.json();
            return (Array.isArray(json?.events) ? json.events : [])
              .map(parseEvent)
              .filter(Boolean) as CbbGame[];
          } catch {
            return [];
          }
        }),
      );
      const byId = new Map<string, CbbGame>();
      for (const g of lists.flat()) byId.set(g.id, g);
      return [...byId.values()].sort((a, b) => a.date.localeCompare(b.date));
    },
  });
}

/** Every AP poll of a season ("2026-27"), for the rank each team had when a game was played. */
export function useCbbPolls(label: string, past = false) {
  return useQuery({
    queryKey: ["cbb-polls", label],
    queryFn: () => getCbbPolls({ data: { label, past } }),
    enabled: /^\d{4}-\d{2}$/.test(label),
    staleTime: past ? Infinity : 60 * 60_000,
    // this season: a new week's poll joins within the hour (the newest also comes from the live poll)
    refetchInterval: past ? false : 60 * 60_000,
    retry: 1,
  });
}

/** One team's games in a past season, with that season's weekly AP ranks on them. */
export function useCbbPastTeamSeason(label: string, teamId: string, enabled: boolean) {
  const games = useQuery({
    queryKey: ["cbb-past-team", label, teamId],
    queryFn: () => getCbbPastTeamSeason({ data: { label, teamId } }),
    enabled,
    staleTime: Infinity,
    retry: 1,
  });
  const polls = useCbbPolls(enabled ? label : "", true);
  const ranked = useMemo(
    () => withPollRanks(games.data ?? [], polls.data, undefined),
    [games.data, polls.data],
  );
  // the team's rank in that season's final poll (after the national championship), for the header
  const finalRank = useQuery({
    queryKey: ["cbb-final-rank", label, teamId],
    queryFn: () => getCbbFinalRank({ data: { label, teamId } }),
    enabled,
    staleTime: Infinity,
    retry: 1,
  });
  return { games: ranked, isLoading: games.isLoading, finalRank: finalRank.data ?? undefined };
}

/** A team's whole season from ESPN (every game to come, not just the next week's). */
export function useCbbTeamSchedule(teamId: string, enabled = true) {
  return useQuery({
    queryKey: ["cbb-team-schedule", teamId],
    queryFn: () => getCbbTeamSchedule({ data: { teamId } }),
    enabled: enabled && /^\d+$/.test(teamId),
    staleTime: 10 * 60_000,
    retry: 1,
  });
}

/**
 * The season's schedule for the dashboard and the home page. If the site's server came back with no live
 * or upcoming games, they're read from ESPN in the browser.
 */
export function useCbbDashSchedule(refetchMs: number | false = 60_000) {
  const schedule = useCbbSchedule(refetchMs);
  const { games: serverGames, teams, conferences, rankings, isLoading } = schedule;
  const serverHasCurrent = serverGames.some((g) => g.status === "live" || g.status === "scheduled");
  const browser = useCbbBrowserGames(!isLoading && !serverHasCurrent);
  const games = useMemo(() => {
    if (serverHasCurrent || !browser.data?.length) return serverGames;
    const known = new Set(serverGames.map((g) => g.id));
    const confIds = new Set(conferences.keys());
    const isD1 = (id: string, confId: string) => confIds.has(teams.get(id)?.confId || confId);
    const extra = browser.data
      .filter((g) => g.status !== "final" && !known.has(g.id))
      .map((g) => {
        const ranked = (side: typeof g.home) => ({
          ...side,
          rank: side.rank ?? rankings[side.team.id],
        });
        const out = { ...g, home: ranked(g.home), away: ranked(g.away) };
        return isD1(g.home.team.id, g.home.team.confId) && isD1(g.away.team.id, g.away.team.confId)
          ? out
          : { ...out, nonDivisionI: true };
      });
    return [...serverGames, ...extra];
  }, [serverGames, serverHasCurrent, browser.data, conferences, teams, rankings]);
  return { ...schedule, games };
}
