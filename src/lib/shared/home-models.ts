/**
 * The home page's model numbers, every league graded together at 1 unit a pick:
 *  - leagues whose picks are tracked live (props-site picks/<league>/season-<label>.json, graded by
 *    scripts/picks/grade-picks.mjs): this season's best bets, at the -110 standard price;
 *  - the lacrosse models (props-site clax/model-v2.json, pll/model.json): their ★/★★ best bets over the
 *    seasons they were graded on (2023-2026), at the posted prices.
 * Plus today's best bets by ESPN game id, for the games lists.
 */
import { useQuery } from "@tanstack/react-query";
import { easternDayOf } from "./home-dates";

const RAW = "https://raw.githubusercontent.com/RJMurph10/GamblingMurpphhhh/props-site";

/** Leagues with live-tracked picks, in the order the ticker shows them. */
export const TRACKED = ["nfl", "cfb", "nba", "cbb", "nhl"] as const;

export interface HomeModel {
  league: string;
  w: number;
  l: number;
  p: number;
  units: number;
  /** Cumulative units, oldest first (one point a day for tracked leagues, a season for lacrosse). */
  series: number[];
  /** "live": this season's tracked picks; "backtest": graded on past seasons. */
  source: "live" | "backtest";
  /** "2026-27" or "2023-26". */
  span: string;
}

/** The season file's label: football and winter seasons start in the fall ("2026-27"). */
export function seasonLabel(now = new Date()) {
  const y = now.getUTCFullYear();
  const start = now.getUTCMonth() >= 6 ? y : y - 1;
  return `${start}-${String(start + 1).slice(2)}`;
}

async function getJson<T>(url: string): Promise<T | null> {
  try {
    const r = await fetch(url);
    return r.ok ? ((await r.json()) as T) : null;
  } catch {
    return null;
  }
}

interface SeasonPick {
  day: string;
  best: boolean;
  dropped?: boolean;
  result: "win" | "loss" | "push" | null;
}

const WIN = 100 / 110;

function tracked(league: string, picks: SeasonPick[], span: string): HomeModel | null {
  const best = picks
    .filter((x) => x.best && !x.dropped && x.result)
    .sort((a, b) => a.day.localeCompare(b.day));
  if (!best.length) return null;
  let w = 0;
  let l = 0;
  let p = 0;
  let u = 0;
  const byDay = new Map<string, number>();
  for (const x of best) {
    if (x.result === "win") {
      w += 1;
      u += WIN;
    } else if (x.result === "loss") {
      l += 1;
      u -= 1;
    } else p += 1;
    byDay.set(x.day, u);
  }
  return { league, w, l, p, units: u, series: [0, ...byDay.values()], source: "live", span };
}

type Record4 = Record<string, Record<string, [number, number, number, number]>>;

function backtest(league: string, record: Record4, rules: string[]): HomeModel | null {
  const seasons = [...new Set(rules.flatMap((r) => Object.keys(record[r] ?? {})))].sort();
  if (!seasons.length) return null;
  let w = 0;
  let l = 0;
  let p = 0;
  let u = 0;
  const series = [0];
  for (const y of seasons) {
    for (const r of rules) {
      const v = record[r]?.[y];
      if (!v) continue;
      w += v[0];
      l += v[1];
      p += v[2];
      u += v[3];
    }
    series.push(u);
  }
  return {
    league,
    w,
    l,
    p,
    units: u,
    series,
    source: "backtest",
    span: `${seasons[0]}-${seasons[seasons.length - 1].slice(2)}`,
  };
}

export interface HomeModels {
  models: HomeModel[];
  /** Every live-tracked league's best bets together, this season. */
  combined: HomeModel | null;
}

async function loadModels(): Promise<HomeModels> {
  const span = seasonLabel();
  const files = await Promise.all(
    TRACKED.map((lg) =>
      getJson<{ picks?: SeasonPick[] }>(`${RAW}/picks/${lg}/season-${span}.json`),
    ),
  );
  const live = files.map((f, i) => (f?.picks ? tracked(TRACKED[i], f.picks, span) : null));
  const combined = tracked(
    "all",
    files.flatMap((f) => f?.picks ?? []),
    span,
  );
  const [clax, pll] = await Promise.all([
    getJson<{ record?: Record4 }>(`${RAW}/clax/model-v2.json`),
    getJson<{ record?: Record4; tiers?: Record<string, string> }>(`${RAW}/pll/model.json`),
  ]);
  const out = live.filter((x): x is HomeModel => Boolean(x));
  if (clax?.record) {
    // the college model's best bets: the ★★ and ★ rules (leans are tracked, not bet)
    const m = backtest(
      "clax",
      clax.record,
      ["stack", "altitude", "home-dog", "model"].filter((r) => clax.record![r]),
    );
    if (m) out.push(m);
  }
  if (pll?.record) {
    const rules = Object.keys(pll.record).filter((r) => (pll.tiers?.[r] ?? "lean") !== "lean");
    const m = backtest("pll", pll.record, rules);
    if (m) out.push(m);
  }
  return { models: out, combined };
}

/** Every league's model record for the home page (refreshed every 10 minutes). */
export function useHomeModels() {
  return useQuery({
    queryKey: ["home-models"],
    queryFn: loadModels,
    staleTime: 10 * 60_000,
    refetchInterval: 10 * 60_000,
  });
}

interface DayPick {
  id: string;
  pick: string;
  best: boolean;
  dropped?: boolean;
}

/** Today's best bets in the tracked leagues, by ESPN game id ("CHA +1.5"). */
export function useTodayPicks() {
  return useQuery({
    queryKey: ["today-picks", easternDayOf(new Date())],
    queryFn: async () => {
      const day = easternDayOf(new Date());
      const files = await Promise.all(
        TRACKED.map((lg) => getJson<{ picks?: DayPick[] }>(`${RAW}/picks/${lg}/${day}.json`)),
      );
      const out: Record<string, string[]> = {};
      files.forEach((f, i) => {
        for (const x of f?.picks ?? []) {
          if (!x.best || x.dropped) continue;
          const key = `${TRACKED[i]}:${x.id.split("-")[0]}`;
          (out[key] ??= []).push(x.pick);
        }
      });
      return out;
    },
    staleTime: 5 * 60_000,
    refetchInterval: 10 * 60_000,
  });
}
