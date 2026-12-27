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
import { useMlbPastWeather, useMlbSchedule } from "@/lib/mlb/use-mlb";
import { getLivePicks } from "@/lib/shared/live-results.functions";
import { liveRecord } from "@/lib/shared/live-results";
import type { HomeModel } from "@/lib/shared/home-models";
import { getModelProps } from "@/lib/shared/model-props.functions";
import { modelPropsRecord, modelPropStars, type ModelPropPick } from "@/lib/shared/model-props";

type Rec = { wins: number; losses: number; pushes: number; units: number };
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
function model(league: string, r: Rec, points: [number, number][], span: string): HomeModel | null {
  if (!r.wins && !r.losses && !r.pushes) return null;
  return {
    league,
    w: r.wins,
    l: r.losses,
    p: r.pushes,
    units: r.units,
    series: [0, ...points.map((x) => x[1])],
    points,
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
  const ready = runsReady && Boolean(live.data && prior.data && hist.data);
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
    return model("nfl", bets.overall, weekPoints(bets.unitsByWeek, source), String(currentSeason));
  }, [ready, source, prior.data, hist.data, forecasts]);
  useReport(ready, value, report);
  return null;
}

export function CfbProbe({ report }: { report: Report }) {
  const { games, isLoading } = useCfbSchedule(false);
  const prior = useCfbPriorSeason();
  const ready = !isLoading && games.length > 0;
  const value = useMemo(() => {
    if (!ready) return null;
    const bets = summarizeModel(runCfbModel(games, prior), "bets");
    const dates = games.map((g) => g.kickoffIso ?? "").filter(Boolean);
    return model("cfb", bets.overall, weekPoints(bets.unitsByWeek, games), seasonOf(dates));
  }, [ready, games, prior]);
  useReport(ready, value, report);
  return null;
}

/** A record with a league's live ★ prop picks added, day by day (tracked picks without a star don't count). */
export function withStarProps(
  r: Rec,
  points: [number, number][],
  picks: ModelPropPick[],
): { rec: Rec; points: [number, number][] } {
  const stars = picks.filter((p) => p.stars > 0 && p.result && p.result !== "void");
  if (!stars.length) return { rec: r, points };
  const add = modelPropsRecord(stars);
  const at = (t: number) =>
    modelPropsRecord(stars.filter((p) => Date.parse(p.date) + 3 * 3_600_000 <= t)).units;
  const base = points.length ? points : [];
  const last = base.length ? base[base.length - 1] : [Date.now(), 0];
  return {
    rec: {
      wins: r.wins + add.wins,
      losses: r.losses + add.losses,
      pushes: r.pushes + add.pushes,
      units: r.units + add.units,
    },
    points: [
      ...base.slice(0, -1).map(([t, u]) => [t, u + at(t)] as [number, number]),
      [last[0], last[1] + add.units],
    ],
  };
}

export function NbaProbe({ report }: { report: Report }) {
  const { games, isLoading } = useNbaSchedule(false);
  const rows = useNbaModelRows(games);
  const props = useQuery({
    queryKey: ["model-props", "nba"],
    queryFn: () => getModelProps({ data: { league: "nba" } }),
    staleTime: 5 * 60_000,
    retry: 1,
  });
  const ready = !isLoading && games.length > 0 && !props.isLoading;
  const value = useMemo(() => {
    if (!ready) return null;
    const dates = games.filter((g) => g.status === "final").map((g) => g.date);
    const pts = dayCutoffs(dates).map(
      (d) => [d.getTime(), summarizeNba(rows, "bets", d).overall.units] as [number, number],
    );
    const all = withStarProps(summarizeNba(rows, "bets").overall, pts, props.data?.picks ?? []);
    return model("nba", all.rec, all.points, seasonOf(dates));
  }, [ready, games, rows, props.data]);
  useReport(ready, value, report);
  return null;
}

/** The college basketball, WNBA and women's college basketball dashboards grade the same way. */
function useGraded<R extends { game: { date: string; status: string } }>(
  league: string,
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
    return model(league, grade(rows).best, pts, seasonOf(dates));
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
  const { ready, value } = useGraded("wnba", games, rows, isLoading, gradeWnbaSeason);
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
  const ready = !isLoading && games.length > 0 && past.ready;
  const value = useMemo(() => {
    if (!ready) return null;
    // one replay for the record and its chart: a replay per day took phones longer than the page waits
    const { stars, starLine } = gradeMlbSeason(games, undefined, past.weather);
    const pts = starLine.map(([d, u]) => [Date.parse(d), u] as [number, number]);
    const dates = games.filter((g) => g.status === "final").map((g) => g.date);
    return model("mlb", stars, pts, seasonOf(dates));
  }, [ready, games, past.weather]);
  useReport(ready, value, report);
  return null;
}

/** The NHL's posted picks: the logged moneylines at the logged price, plus its live ★ props (blocked shots unders). */
export function NhlProbe({ report }: { report: Report }) {
  const q = useQuery({
    queryKey: ["live-picks", "nhl"],
    queryFn: () => getLivePicks({ data: { league: "nhl" } }),
    staleTime: 10 * 60_000,
  });
  const props = useQuery({
    queryKey: ["model-props", "nhl"],
    queryFn: () => getModelProps({ data: { league: "nhl" } }),
    staleTime: 5 * 60_000,
    retry: 1,
  });
  const ready = !q.isLoading && !props.isLoading;
  const value = useMemo(() => {
    const picks = (q.data ?? []).filter((p) => p.market === "moneyline" && p.best);
    const days = [...new Set(picks.filter((p) => p.result).map((p) => p.day))].sort();
    const pts = days.map(
      (d) =>
        [Date.parse(`${d}T23:59:00Z`), liveRecord(picks.filter((p) => p.day <= d)).units] as [
          number,
          number,
        ],
    );
    // the file has no stars for the NHL: its rules' own do
    const all = withStarProps(
      liveRecord(picks),
      pts,
      (props.data?.picks ?? [])
        .filter((p) => modelPropStars("nhl", p) > 0)
        .map((p) => ({ ...p, stars: 1 })),
    );
    return model("nhl", all.rec, all.points, seasonOf(days));
  }, [q.data, props.data]);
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
