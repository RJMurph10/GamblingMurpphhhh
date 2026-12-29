/**
 * Each league's ★ best-bets record for the home page, worked out exactly as that league's dashboard does
 * ("Model edge · ★ best bets"), plus the NBA's live ★ prop picks: the same data hooks, the same model and the same grading. One small
 * invisible component per league; the home page mounts them one after another (so it doesn't ask for
 * every league's season at once) and each reports its record and a units-over-time line.
 */
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Game } from "@/data/shared/games";
import { getLiveSchedule, getPriorSeasonResults } from "@/lib/shared/espn.functions";
import { summarizeModel, type GameModelRow } from "@/lib/shared/game-model";
import { getNflHistory } from "@/lib/shared/history.functions";
import { pastRunsReady, readHistory, runModelWithHistory } from "@/lib/nfl/model-history";
import { useKickoffForecasts } from "@/components/nfl/WatchList";
import { runCfbModel } from "@/lib/cfb/cfb-model";
import { useCfbPriorSeason, useCfbSchedule } from "@/lib/cfb/use-cfb";
import { summarizeNba } from "@/lib/nba/nba-model";
import { useNbaModelRows, useNbaSchedule } from "@/lib/nba/use-nba";
import { gradeCbbSeason } from "@/lib/cbb/cbb-model";
import { useCbbModel, useCbbSchedule } from "@/lib/cbb/use-cbb";
import { gradeWnbaSeason } from "@/lib/wnba/wnba-model";
import { useWnbaModel, useWnbaSchedule } from "@/lib/wnba/use-wnba";
import { gradeWcbbSeason } from "@/lib/wcbb/wcbb-model";
import { useWcbbModel, useWcbbSchedule } from "@/lib/wcbb/use-wcbb";
import { gradeMlbSeason } from "@/lib/mlb/mlb-model";
import { useMlbPastWeather, useMlbSchedule, useMlbWeather } from "@/lib/mlb/use-mlb";
import { getLivePicks } from "@/lib/shared/live-results.functions";
import { liveRecord } from "@/lib/shared/live-results";
import { addDays, daysOfBets, daysOfRows, type Days } from "@/lib/shared/calendar";
import type { HomeModel } from "@/lib/shared/home-models";
import { topFromLines, topFromProps, type TopBet } from "@/lib/shared/top-bets";
import { nhlCounted } from "@/lib/shared/game-bets";
import { useNhlSchedule } from "@/lib/nhl/use-nhl";
import {
  useBackfillPropPicks,
  useMlbPropPicks,
  useCfbPropPicks,
  useNbaPropPicks,
  useNflPropPicks,
  useNhlPropPicks,
} from "@/components/shared/use-prop-picks";
import { useWithMlbSpots } from "@/components/mlb/use-mlb-spots";
import {
  footballLines,
  footballRef,
  hoopsLines,
  hoopsRef,
  mlbLines,
  nhlLines,
  tally,
  type HoopsLeague,
  type HoopsRow,
} from "@/lib/shared/model-tabs";
import { backfillLinePicks, gameFinder, type PropPick } from "@/lib/shared/prop-picks";
import {
  addPropPoints,
  addTallies,
  recOf,
  seasonBest,
  starProps,
  tallyOf,
  type Rec,
} from "@/lib/shared/season-best";

type Report = (m: HomeModel | null) => void;

/** The days from the first finished game to today, for a units-over-time line (one point a day). */
function dayCutoffs(dates: string[]): Date[] {
  const sorted = dates.filter(Boolean).sort();
  if (!sorted.length) return [];
  const out: Date[] = [];
  const end = Math.min(Date.now(), Date.parse(sorted[sorted.length - 1]) + 86_400_000);
  for (
    let t = Date.parse(sorted[0].slice(0, 10)) + 86_400_000;
    t <= end + 86_400_000;
    t += 86_400_000
  )
    out.push(new Date(t));
  // at most ~120 points: every other day (or week) on long seasons
  const step = Math.ceil(out.length / 120);
  return out.filter((_, i) => i % step === 0 || i === out.length - 1);
}

/** points: [time, cumulative units] after each day (or week), oldest first. */
function model(
  league: string,
  r: Rec,
  points: [number, number][],
  span: string,
  days: Days,
  bets: TopBet[] = [],
): HomeModel | null {
  // a season with no result yet still has bets for today
  if (!r.wins && !r.losses && !r.pushes && !bets.length) return null;
  return {
    league,
    w: r.wins,
    l: r.losses,
    p: r.pushes,
    units: r.units,
    series: [0, ...points.map((x) => x[1])],
    points,
    days,
    bets,
    source: "live",
    span,
  };
}

/** Each graded week's cumulative units, dated by that week's last game. */
function weekPoints(
  weeks: { week: number; units: number }[],
  games: { week: number; kickoffIso?: string }[],
): [number, number][] {
  return weeks.map((w) => {
    const ts = games
      .filter((g) => g.week === w.week && g.kickoffIso)
      .map((g) => Date.parse(g.kickoffIso!));
    return [ts.length ? Math.max(...ts) : 0, w.units] as [number, number];
  });
}

/** Football's ★ game bets by day. */
const footballDays = (rows: GameModelRow[]) =>
  daysOfRows(
    rows,
    (r) => r.game.kickoffIso,
    (day) => summarizeModel(day, "bets").overall,
  );

/** Report once the record is ready (and again if it changes). */
function useReport(ready: boolean, value: HomeModel | null, report: Report) {
  useEffect(() => {
    if (ready) report(value);
  }, [ready, value, report]);
}

const seasonOf = (dates: string[]) => {
  const ys = dates.map((d) => d.slice(0, 4)).sort();
  if (!ys.length) return "";
  const a = ys[0];
  const b = ys[ys.length - 1];
  return a === b ? a : `${a}-${b.slice(2)}`;
};

export function NflProbe({ report }: { report: Report }) {
  const live = useQuery({
    queryKey: ["live-schedule"],
    queryFn: () => getLiveSchedule(),
    staleTime: 30_000,
  });
  const prior = useQuery({
    queryKey: ["prior-season-results"],
    queryFn: () => getPriorSeasonResults(),
    staleTime: 12 * 60 * 60_000,
  });
  const hist = useQuery({
    queryKey: ["nfl-history-v2"],
    queryFn: () => getNflHistory(),
    staleTime: 60 * 60_000,
  });
  const source: Game[] = useMemo(() => live.data ?? [], [live.data]);
  const slateWeek = useMemo(() => {
    const open = source.filter((g) => g.status !== "final").map((g) => g.week);
    return open.length ? Math.min(...open) : null;
  }, [source]);
  const { forecasts } = useKickoffForecasts(source, slateWeek);
  const [runsReady, setRunsReady] = useState(false);
  useEffect(() => {
    void pastRunsReady().then(() => setRunsReady(true));
  }, []);
  const refs = useMemo(() => source.map(footballRef), [source]);
  const props = useNflPropPicks(refs);
  const ready = runsReady && !props.loading && Boolean(live.data && prior.data && hist.data);
  const value = useMemo(() => {
    if (!ready) return null;
    const { games, currentSeason, upcoming, qbRows } = readHistory(hist.data);
    const rows: GameModelRow[] = runModelWithHistory(
      source,
      prior.data ?? [],
      games.filter((h) => h.season < currentSeason),
      {
        season: currentSeason,
        games: games.filter((h) => h.season === currentSeason),
        upcoming,
        forecasts,
      },
      { qbRows },
    );
    const bets = summarizeModel(rows, "bets");
    return withProps(
      "nfl",
      bets.overall,
      weekPoints(bets.unitsByWeek, source),
      props.picks,
      String(currentSeason),
      footballDays(rows),
      topFromLines("nfl", footballLines(rows)),
    );
  }, [ready, source, prior.data, hist.data, forecasts, props.picks]);
  useReport(ready, value, report);
  return null;
}

export function CfbProbe({ report }: { report: Report }) {
  const { games, isLoading } = useCfbSchedule(false);
  const prior = useCfbPriorSeason();
  const props = useCfbPropPicks();
  const ready = !isLoading && games.length > 0 && !props.loading;
  const value = useMemo(() => {
    if (!ready) return null;
    const rows = runCfbModel(games, prior);
    const bets = summarizeModel(rows, "bets");
    const dates = games.map((g) => g.kickoffIso ?? "").filter(Boolean);
    return withProps(
      "cfb",
      bets.overall,
      weekPoints(bets.unitsByWeek, games),
      props.picks,
      seasonOf(dates),
      footballDays(rows),
      topFromLines("cfb", footballLines(rows)),
    );
  }, [ready, games, prior, props.picks]);
  useReport(ready, value, report);
  return null;
}

/** The league's ★ record with its ★ props, the same way its dashboard counts it. */
function withProps(
  league: string,
  lines: Rec,
  pts: [number, number][],
  picks: PropPick[],
  span: string,
  days: Days,
  bets: TopBet[] = [],
) {
  const props = daysOfBets(starProps(picks));
  return model(
    league,
    recOf(seasonBest(lines, picks).all),
    addPropPoints(pts, picks),
    span,
    addDays(days, props),
    [...bets, ...topFromProps(league as TopBet["league"], picks)],
  );
}

export function NbaProbe({ report }: { report: Report }) {
  const { games, isLoading } = useNbaSchedule(false);
  const rows = useNbaModelRows(games);
  const refs = useMemo(() => games.map(hoopsRef), [games]);
  const props = useNbaPropPicks(refs);
  const ready = !isLoading && games.length > 0 && !props.loading;
  const value = useMemo(() => {
    if (!ready) return null;
    const dates = games.filter((g) => g.status === "final").map((g) => g.date);
    const pts = dayCutoffs(dates).map(
      (d) => [d.getTime(), summarizeNba(rows, "bets", d).overall.units] as [number, number],
    );
    const days = daysOfRows(
      rows,
      (r) => r.game.date,
      (day) => summarizeNba(day, "bets").overall,
    );
    return withProps(
      "nba",
      summarizeNba(rows, "bets").overall,
      pts,
      props.picks,
      seasonOf(dates),
      days,
      topFromLines("nba", hoopsLines(rows as HoopsRow[], "nba")),
    );
  }, [ready, games, rows, props.picks]);
  useReport(ready, value, report);
  return null;
}

/** The college basketball, WNBA and women's college basketball dashboards grade the same way. */
function useGraded<R extends HoopsRow>(
  league: Extract<HoopsLeague, "cbb" | "wcbb">,
  games: { date: string; status: string }[],
  rows: R[],
  loading: boolean,
  grade: (rows: R[], before?: Date) => { best: Rec },
) {
  const ready = !loading && games.length > 0;
  const value = useMemo(() => {
    if (!ready) return null;
    const dates = games.filter((g) => g.status === "final").map((g) => g.date);
    const pts = dayCutoffs(dates).map(
      (d) => [d.getTime(), grade(rows, d).best.units] as [number, number],
    );
    const days = daysOfRows(
      rows,
      (r) => r.game.date,
      (day) => grade(day).best,
    );
    return model(
      league,
      grade(rows).best,
      pts,
      seasonOf(dates),
      days,
      topFromLines(league, hoopsLines(rows, league)),
    );
  }, [ready, games, rows, league, grade]);
  return { ready, value };
}

export function CbbProbe({ report }: { report: Report }) {
  const { games, isLoading } = useCbbSchedule(false);
  const rows = useCbbModel(games);
  const { ready, value } = useGraded("cbb", games, rows, isLoading, gradeCbbSeason);
  useReport(ready, value, report);
  return null;
}

export function WnbaProbe({ report }: { report: Report }) {
  const { games, isLoading } = useWnbaSchedule(false);
  const rows = useWnbaModel(games);
  const refs = useMemo(() => games.map(hoopsRef), [games]);
  const props = useBackfillPropPicks("wnba", refs);
  const ready = !isLoading && games.length > 0 && !props.loading;
  const value = useMemo(() => {
    if (!ready) return null;
    const dates = games.filter((g) => g.status === "final").map((g) => g.date);
    const streak = backfillLinePicks(props.season, gameFinder(refs), ["wnba-streak"]);
    const upTo = (d: Date) => tally(streak.filter((p) => Date.parse(p.game.when) < d.getTime()));
    const pts = dayCutoffs(dates).map(
      (d) => [d.getTime(), gradeWnbaSeason(rows, d).best.units + upTo(d).u] as [number, number],
    );
    const lines = recOf(addTallies(tallyOf(gradeWnbaSeason(rows).best), tally(streak)));
    const days = addDays(
      daysOfRows(
        rows,
        (r) => r.game.date,
        (day) => gradeWnbaSeason(day).best,
      ),
      daysOfBets(streak.map((p) => ({ when: p.game.when, result: p.result, units: p.units }))),
    );
    return withProps("wnba", lines, pts, props.picks, seasonOf(dates), days, [
      ...topFromLines("wnba", hoopsLines(rows as HoopsRow[], "wnba")),
      ...topFromLines("wnba", streak),
    ]);
  }, [ready, games, rows, refs, props.season, props.picks]);
  useReport(ready, value, report);
  return null;
}

export function WcbbProbe({ report }: { report: Report }) {
  const { games, isLoading } = useWcbbSchedule(false);
  const rows = useWcbbModel(games);
  const { ready, value } = useGraded("wcbb", games, rows, isLoading, gradeWcbbSeason);
  useReport(ready, value, report);
  return null;
}

export function MlbProbe({ report }: { report: Report }) {
  const { games, isLoading } = useMlbSchedule(false);
  const past = useMlbPastWeather(games);
  // the forecasts, for today's picks
  const { weather: ahead } = useMlbWeather(games);
  const graded = !isLoading && games.length > 0 && past.ready;
  const refs = useMemo(() => games.map(hoopsRef), [games]);
  const props = useMlbPropPicks(refs);
  // one replay for the record and its chart: a replay per day took phones longer than the page waits
  const replay = useMemo(() => {
    const calls: Parameters<typeof mlbLines>[0] = [];
    if (!graded) return { stars: null, starLine: [], lines: [] };
    const { stars, starLine } = gradeMlbSeason(
      games,
      undefined,
      { ...past.weather, ...ahead },
      (c) => calls.push(c),
    );
    return { stars, starLine, lines: mlbLines(calls) };
  }, [graded, games, past.weather, ahead]);
  const { picks, spots, loading } = useWithMlbSpots(replay.lines, refs, props.season);
  const ready = graded && !props.loading && !loading;
  const value = useMemo(() => {
    const { stars, starLine } = replay;
    if (!ready || !stars) return null;
    const dates = games.filter((g) => g.status === "final").map((g) => g.date);
    // the running total's steps are the bets
    const bets = starLine.map(([when, u], i) => {
      const units = u - (i ? starLine[i - 1][1] : 0);
      return { when, result: units > 0 ? "win" : units < 0 ? "loss" : "push", units };
    });
    const extra = spots
      .filter((p) => p.result)
      .map((p) => ({ when: p.game.when, result: p.result!, units: p.units }));
    const all = [...bets, ...extra].sort((a, b) => a.when.localeCompare(b.when));
    let sum = 0;
    return withProps(
      "mlb",
      recOf(addTallies(tallyOf(stars), tally(spots))),
      all.map((b) => [Date.parse(b.when), (sum += b.units)] as [number, number]),
      props.picks,
      seasonOf(dates),
      daysOfBets(all),
      topFromLines("mlb", picks),
    );
  }, [ready, replay, games, spots, picks, props.picks]);
  useReport(ready, value, report);
  return null;
}

/** The NHL: the logged picks that count, at the logged price, plus its ★ props (blocked shots unders). */
export function NhlProbe({ report }: { report: Report }) {
  const q = useQuery({
    queryKey: ["live-picks", "nhl"],
    queryFn: () => getLivePicks({ data: { league: "nhl" } }),
    staleTime: 10 * 60_000,
  });
  const { games, isLoading } = useNhlSchedule(false);
  const refs = useMemo(() => games.map(hoopsRef), [games]);
  const props = useNhlPropPicks(refs);
  const ready = !q.isLoading && !isLoading && !props.loading;
  const value = useMemo(() => {
    const picks = nhlCounted(q.data ?? []);
    const days = [...new Set(picks.filter((p) => p.result).map((p) => p.day))].sort();
    const pts = days.map(
      (d) =>
        [Date.parse(`${d}T23:59:00Z`), liveRecord(picks.filter((p) => p.day <= d)).units] as [
          number,
          number,
        ],
    );
    const dates = games.filter((g) => g.status === "final").map((g) => g.date);
    const byDay = Object.fromEntries(
      days.map((d) => {
        const r = liveRecord(picks.filter((p) => p.day === d));
        return [d, [r.wins, r.losses, r.pushes, r.units]];
      }),
    ) as Days;
    return withProps("nhl", liveRecord(picks), pts, props.picks, seasonOf(dates), byDay, [
      ...topFromLines(
        "nhl",
        nhlLines(
          games.map((game) => ({ game, picks: [], trackedPick: null, trackedMove: null })),
          q.data ?? [],
        ),
      ),
    ]);
  }, [q.data, props.picks, games]);
  useReport(ready, value, report);
  return null;
}

/** In the order they're worked out (the ticker keeps this order too). */
export const PROBES: [string, (p: { report: Report }) => null][] = [
  ["nfl", NflProbe],
  ["cfb", CfbProbe],
  ["nba", NbaProbe],
  ["cbb", CbbProbe],
  ["nhl", NhlProbe],
  ["mlb", MlbProbe],
  ["wnba", WnbaProbe],
  ["wcbb", WcbbProbe],
];
