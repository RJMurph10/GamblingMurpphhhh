/**
 * One league's games on the home page: the same Live, Upcoming (a tab per day) and Recent panels as that
 * league's dashboard, fed by the same data hooks, so the two always look alike and show the same lines.
 */
import { useMemo, type ComponentType } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { LiveGamesPanel, RecentGamesPanel, UpcomingGames } from "@/components/shared/GameTables";
import { CbaseRecentGames, CbaseUpcomingGames } from "@/components/cbase/CbaseDashTables";
import { rowFromLined, rowFromUpcoming } from "@/components/cbase/CbaseBits";
import { CbbLiveGames, CbbRecentGames, CbbUpcomingGames } from "@/components/cbb/CbbDashTables";
import { ClaxResults, ClaxUpcoming } from "@/components/clax/ClaxTables";
import { MlbGamesTable, MlbRecentGames, MlbUpcomingGames } from "@/components/mlb/MlbGamesTable";
import { NbaLivePanel, NbaRecentGames, NbaUpcomingGames } from "@/components/nba/NbaTables";
import { NhlLivePanel, NhlRecentGames, NhlUpcomingGames } from "@/components/nhl/NhlTables";
import { NllDashGames, NllUpcomingGames } from "@/components/nll/NllDashGames";
import { PllDashGames, PllUpcomingGames } from "@/components/pll/PllDashGames";
import {
  WcbbLiveGames,
  WcbbRecentGames,
  WcbbUpcomingGames,
} from "@/components/wcbb/WcbbDashTables";
import {
  WnbaLiveGames,
  WnbaRecentGames,
  WnbaUpcomingGames,
} from "@/components/wnba/WnbaDashTables";
import type { Game } from "@/data/shared/games";
import { useCbaseSeason } from "@/lib/cbase/use-cbase";
import { useCbbDashSchedule } from "@/lib/cbb/use-cbb";
import { useCfbSchedule } from "@/lib/cfb/use-cfb";
import { claxSeasonOf } from "@/lib/clax/clax";
import { useClaxSeason } from "@/lib/clax/use-clax";
import { etDayKey } from "@/lib/mlb/mlb";
import { useMlbSchedule } from "@/lib/mlb/use-mlb";
import { useNbaSchedule } from "@/lib/nba/use-nba";
import { useNhlSchedule } from "@/lib/nhl/use-nhl";
import { nllSeasonOf } from "@/lib/nll/nll";
import { useNllLines, useNllSeason } from "@/lib/nll/use-nll";
import { isPllClubId } from "@/lib/pll/pll";
import { currentPllSeason, usePllLines, usePllSeason } from "@/lib/pll/use-pll";
import { getLiveSchedule } from "@/lib/shared/espn.functions";
import { scheduleBusy } from "@/lib/shared/schedule-busy";
import { useWcbbSchedule } from "@/lib/wcbb/use-wcbb";
import { useWnbaSchedule } from "@/lib/wnba/use-wnba";

const emptyText = (loading: boolean, error: boolean) =>
  loading
    ? "Loading games from ESPN…"
    : error
      ? "Could not load games from ESPN. Try refreshing shortly."
      : "No completed games yet.";

const viewAll = (to: "/pll/games" | "/nll/games") => (
  <Link to={to} className="font-mono text-[11px] text-acc">
    View all →
  </Link>
);

type Dated = { id: string; date: string; status: string };
const isLive = (g: { status: string }) => g.status === "live";
const isNext = (g: { status: string }) => g.status === "scheduled";
/** Finished games with a score, newest first. */
const newest = <G extends Dated>(games: G[], keep: (g: G) => boolean) =>
  games
    .filter((g) => g.status === "final" && keep(g))
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date) || b.id.localeCompare(a.id));
const scored = (g: { home: { score?: number | null }; away: { score?: number | null } }) =>
  g.home.score != null && g.away.score != null;
/** The basketball dashboards' recent five: games that had a line, if any did. */
const linedFive = <G extends { odds?: { spread?: number | null; total?: number | null } | null }>(
  finals: G[],
) => {
  const lined = finals.filter((g) => g.odds?.spread != null || g.odds?.total != null);
  return (lined.length ? lined : finals).slice(0, 5);
};

function Football({
  games,
  to,
  loading,
  error,
}: {
  games: Game[];
  to: "/games" | "/cfb/games";
  loading: boolean;
  error: boolean;
}) {
  const recent = useMemo(() => {
    const t = (g: Game) => (g.kickoffIso ? Date.parse(g.kickoffIso) : 0);
    return games
      .filter((g) => g.status === "final")
      .sort((a, b) => b.week - a.week || t(b) - t(a))
      .slice(0, 5);
  }, [games]);
  return (
    <>
      <LiveGamesPanel games={games.filter(isLive)} />
      {games.some(isNext) ? <UpcomingGames games={games} /> : null}
      <RecentGamesPanel games={recent} allGamesTo={to} emptyText={emptyText(loading, error)} />
    </>
  );
}

function Nfl() {
  const q = useQuery({
    queryKey: ["live-schedule"],
    queryFn: () => getLiveSchedule(),
    refetchInterval: (x) => (scheduleBusy(x.state.data ?? []) ? 1_500 : 60_000),
    staleTime: 30_000,
    retry: 1,
  });
  return <Football games={q.data ?? []} to="/games" loading={q.isLoading} error={q.isError} />;
}

function Cfb() {
  const q = useCfbSchedule(60_000);
  return <Football games={q.games} to="/cfb/games" loading={q.isLoading} error={q.isError} />;
}

function Nba() {
  const { games, isLoading, isError } = useNbaSchedule(60_000);
  const recent = useMemo(() => newest(games, scored).slice(0, 5), [games]);
  return (
    <>
      <NbaLivePanel games={games.filter(isLive)} />
      {games.some(isNext) ? <NbaUpcomingGames games={games} /> : null}
      <NbaRecentGames games={recent} emptyText={emptyText(isLoading, isError)} />
    </>
  );
}

function Nhl() {
  const { games, isLoading, isError } = useNhlSchedule(60_000);
  const recent = useMemo(
    () => newest(games, (g) => scored(g) && g.part !== "pre").slice(0, 5),
    [games],
  );
  return (
    <>
      <NhlLivePanel games={games.filter(isLive)} />
      {games.some(isNext) ? <NhlUpcomingGames games={games} /> : null}
      <NhlRecentGames games={recent} emptyText={emptyText(isLoading, isError)} />
    </>
  );
}

function Cbb() {
  const { games: all, isLoading, isError } = useCbbDashSchedule(60_000);
  const games = useMemo(() => all.filter((g) => !g.nonDivisionI), [all]);
  const recent = useMemo(() => linedFive(newest(games, scored)), [games]);
  return (
    <>
      <CbbLiveGames games={games.filter(isLive)} />
      {games.some(isNext) ? <CbbUpcomingGames games={games} /> : null}
      <CbbRecentGames games={recent} emptyText={emptyText(isLoading, isError)} />
    </>
  );
}

function Wcbb() {
  const { games: all, isLoading, isError } = useWcbbSchedule(60_000);
  const games = useMemo(() => all.filter((g) => !g.nonDivisionI), [all]);
  const recent = useMemo(() => linedFive(newest(games, scored)), [games]);
  return (
    <>
      <WcbbLiveGames games={games.filter(isLive)} />
      {games.some(isNext) ? <WcbbUpcomingGames games={games} /> : null}
      <WcbbRecentGames games={recent} emptyText={emptyText(isLoading, isError)} />
    </>
  );
}

function Wnba() {
  const { games, isLoading, isError } = useWnbaSchedule(60_000);
  const recent = useMemo(() => linedFive(newest(games, scored)), [games]);
  return (
    <>
      <WnbaLiveGames games={games.filter(isLive)} />
      {games.some(isNext) ? <WnbaUpcomingGames games={games} /> : null}
      <WnbaRecentGames games={recent} emptyText={emptyText(isLoading, isError)} />
    </>
  );
}

function Mlb() {
  const { games, isLoading, isError } = useMlbSchedule(60_000);
  const live = games.filter(isLive);
  const upcoming = useMemo(() => {
    const next = games.filter(isNext).sort((a, b) => a.date.localeCompare(b.date));
    return next.filter((g) => etDayKey(g.date) === etDayKey(next[0].date));
  }, [games]);
  const recent = useMemo(() => newest(games, scored).slice(0, 8), [games]);
  return (
    <>
      {live.length ? <MlbGamesTable title="Live now" games={live} live /> : null}
      {upcoming.length ? <MlbUpcomingGames games={upcoming} /> : null}
      <MlbRecentGames games={recent} emptyText={emptyText(isLoading, isError)} />
    </>
  );
}

function Cbase() {
  const { data, isLoading, isError } = useCbaseSeason();
  const teams = useMemo(() => data?.teams ?? {}, [data]);
  const upcoming = (data?.upcoming ?? []).map((g) => rowFromUpcoming(g, teams));
  const recent = useMemo(
    () =>
      [...(data?.lined ?? [])]
        .sort((a, b) => b.start.localeCompare(a.start))
        .slice(0, 5)
        .map((g) => rowFromLined(g, teams)),
    [data, teams],
  );
  return (
    <>
      {upcoming.length ? (
        <CbaseUpcomingGames rows={upcoming} teams={teams} empty="No upcoming games with lines." />
      ) : null}
      <CbaseRecentGames
        title="Recent games"
        compact
        rows={recent}
        teams={teams}
        empty={emptyText(isLoading, isError)}
      />
    </>
  );
}

function Clax() {
  const q = useClaxSeason(claxSeasonOf());
  const games = q.data.games;
  const live = games.filter(isLive);
  const recent = games
    .filter((g) => g.status === "final")
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 12);
  return (
    <>
      {live.length ? <ClaxResults title="Live games" games={live} emptyText="" /> : null}
      {games.some(isNext) ? (
        <ClaxUpcoming games={games} emptyText="No games in the next week." />
      ) : null}
      <ClaxResults
        title="Recent games"
        games={recent}
        emptyText={q.isLoading ? "Loading…" : "No finished games yet."}
      />
    </>
  );
}

const now = <span className="label-mono text-acc">now</span>;

function Pll() {
  const q = usePllSeason(currentPllSeason());
  const lines = usePllLines().data ?? null;
  const s = q.data;
  // national-team and all-star games share ESPN's PLL feed: club games only
  const games = (s?.games ?? []).filter(
    (g) => isPllClubId(g.home.teamId) && isPllClubId(g.away.teamId),
  );
  const live = games.filter(isLive);
  const upcoming = games.filter(isNext).slice(0, 6);
  const recent = games
    .filter((g) => g.status === "final")
    .reverse()
    .slice(0, 6);
  return (
    <>
      {live.length ? (
        <PllDashGames title="Live" games={live} season={s} lines={lines} emptyText="" aside={now} />
      ) : null}
      {upcoming.length ? <PllUpcomingGames games={upcoming} season={s} lines={lines} /> : null}
      <PllDashGames
        title="Recent games"
        stacked
        games={recent}
        season={s}
        lines={lines}
        emptyText={emptyText(q.isLoading, q.isError)}
        aside={viewAll("/pll/games")}
      />
    </>
  );
}

function Nll() {
  const season = nllSeasonOf();
  const q = useNllSeason(season);
  const lines = useNllLines(season).data ?? null;
  const s = q.data;
  const games = s?.games ?? [];
  const live = games.filter(isLive);
  const upcoming = games.filter(isNext).slice(0, 10);
  const recent = games
    .filter((g) => g.status === "final")
    .reverse()
    .slice(0, 10);
  return (
    <>
      {live.length ? (
        <NllDashGames title="Live" games={live} season={s} lines={lines} emptyText="" aside={now} />
      ) : null}
      {upcoming.length ? <NllUpcomingGames games={upcoming} season={s} lines={lines} /> : null}
      <NllDashGames
        title="Recent games"
        stacked
        games={recent}
        season={s}
        lines={lines}
        emptyText={emptyText(q.isLoading, q.isError)}
        aside={viewAll("/nll/games")}
      />
    </>
  );
}

const LEAGUE: Record<string, ComponentType> = {
  nfl: Nfl,
  cfb: Cfb,
  nba: Nba,
  nhl: Nhl,
  mlb: Mlb,
  cbb: Cbb,
  wcbb: Wcbb,
  wnba: Wnba,
  cbase: Cbase,
  clax: Clax,
  pll: Pll,
  nll: Nll,
};

export function LeagueGames({ league }: { league: string }) {
  const Games = LEAGUE[league];
  return Games ? <Games /> : null;
}
