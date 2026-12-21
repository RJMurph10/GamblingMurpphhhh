/**
 * The home page's lacrosse model numbers (props-site clax/model-v2.json, pll/model.json): one season of
 * their ★/★★ best bets (2026 for now), at the posted prices, dated by game. The other leagues' records
 * are worked out on the page the way each dashboard does (components/home/HomeModelProbes.tsx).
 * Plus today's best bets by ESPN game id, for the games lists.
 */
import { useQuery } from "@tanstack/react-query";
import { easternDayOf } from "./home-dates";
import PLL_2026 from "@/data/pll-2026-schedule.json";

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
  /** [time, cumulative units] after each graded day or week (the leagues worked out on the page). */
  points?: [number, number][];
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

type Pick = [string, string, number, number | null, number | null, string];
type ModelFile = { games?: Record<string, [unknown, unknown, Pick[], unknown?]> };

/** The lacrosse models' price math: their best bets are graded at the posted price (−115 if none). */
const pay = (price: number | null) => {
  const p = price == null || Math.abs(price) < 100 || Math.abs(price) > 300 ? -115 : price;
  return p < 0 ? 100 / Math.abs(p) : p / 100;
};

/**
 * One season of a lacrosse model's best bets (★ and ★★; leans are tracked, not bet), dated by each game,
 * so the home page shows the 2026 season like every other league rather than 2023-26 added up (owner).
 */
function lacrosseSeason(
  league: string,
  file: ModelFile | null,
  dateOf: (id: string) => string | undefined,
  season: string,
): HomeModel | null {
  const graded: [number, number][] = [];
  let w = 0;
  let l = 0;
  let p = 0;
  for (const [id, row] of Object.entries(file?.games ?? {})) {
    const day = dateOf(id);
    if (!day?.startsWith(season)) continue;
    for (const [, , , price, res, tier] of row[2] ?? []) {
      if (tier === "lean" || res == null) continue;
      const u = res === 1 ? pay(price) : res === 0 ? -1 : 0;
      if (res === 1) w += 1;
      else if (res === 0) l += 1;
      else p += 1;
      graded.push([Date.parse(`${day.slice(0, 10)}T23:00:00Z`), u]);
    }
  }
  if (!graded.length) return null;
  graded.sort((x, y) => x[0] - y[0]);
  let run = 0;
  const points = graded.map(([t, u]) => [t, (run += u)] as [number, number]);
  return {
    league,
    w,
    l,
    p,
    units: run,
    series: [0, ...points.map((x) => x[1])],
    points,
    source: "live",
    span: season,
  };
}

export interface HomeModels {
  models: HomeModel[];
}

/** The season the lacrosse numbers show: this year's once its first games are played (February), else last year's. */
const lacrosseYear = () => {
  const now = new Date();
  return String(now.getUTCMonth() >= 1 ? now.getUTCFullYear() : now.getUTCFullYear() - 1);
};

async function loadModels(): Promise<HomeModels> {
  let year = lacrosseYear();
  const load = (y: string) =>
    Promise.all([
      getJson<ModelFile>(`${RAW}/clax/model-v2.json`),
      getJson<{ games?: [string, string][] } | [string, string][]>(`${RAW}/clax/ncaa-${y}.json`),
      getJson<ModelFile>(`${RAW}/pll/model.json`),
    ]);
  let [clax, ncaa, pll] = await load(year);
  // before a new season has a schedule, stay on the last one
  if (!ncaa) {
    year = String(Number(year) - 1);
    [clax, ncaa, pll] = await load(year);
  }
  const rows = (Array.isArray(ncaa) ? ncaa : (ncaa?.games ?? [])) as [string, string][];
  const claxDays = new Map(rows.map((r) => [String(r[0]), String(r[1])]));
  const pllDays = new Map<string, string>();
  for (const w of PLL_2026.weeks ?? [])
    for (const g of w.games ?? []) if (g.espnId) pllDays.set(String(g.espnId), g.date);
  const out: HomeModel[] = [];
  const c = lacrosseSeason("clax", clax, (id) => claxDays.get(id), year);
  if (c) out.push(c);
  const p = lacrosseSeason("pll", pll, (id) => pllDays.get(id), year);
  if (p) out.push(p);
  return { models: out };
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
