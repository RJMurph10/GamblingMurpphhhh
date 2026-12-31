/**
 * NFL player yards by quarter: our number for each part of the game and the tracked picks (props-site
 * nfl/quarters-<season>.json, written by scripts/nfl/quarters/quarters.py after every price pull).
 */
import { useQuery } from "@tanstack/react-query";
import { fetchJson } from "@/lib/shared/fetch-json";

const RAW = "https://raw.githubusercontent.com/RJMurph10/GamblingMurpphhhh/props-site/nfl";

export type QuarterStat = "py" | "ry" | "cy" | "rc" | "pc" | "rr" | "pr";
export type QuarterPart = "1" | "2" | "3" | "4" | "h1" | "h2";

export interface QuarterPlayer {
  id: string;
  name: string;
  team: string;
  pos: string;
  /** Full-game line, then our number for the 1st, 2nd, 3rd and 4th quarter and the 1st half. */
  stats: Partial<Record<QuarterStat, number[]>>;
}
export interface QuarterGame {
  id: string;
  away: string;
  home: string;
  commence: string;
  priced: string;
  players: QuarterPlayer[];
}
export interface QuarterPick {
  game: string;
  commence: string;
  away: string;
  home: string;
  id: string;
  name: string;
  team: string;
  stat: QuarterStat;
  part: QuarterPart;
  side: "over" | "under";
  line: number;
  price: number;
  book: string;
  /** Our chance averaged with the sportsbook's. */
  chance: number;
  edge: number;
  got?: number;
  result?: "win" | "loss" | "push" | "void";
  units?: number;
}
export interface QuarterFile {
  season: number;
  updated: string;
  labels: Record<QuarterStat, string>;
  /** Wins, losses, pushes, units. */
  record: [number, number, number, number];
  games: QuarterGame[];
  past?: Record<string, QuarterGame>;
  picks: QuarterPick[];
}

export const PART_NAME: Record<QuarterPart, string> = {
  "1": "1st quarter",
  "2": "2nd quarter",
  "3": "3rd quarter",
  "4": "4th quarter",
  h1: "1st half",
  h2: "2nd half",
};
export const STAT_NAME: Record<QuarterStat, string> = {
  py: "passing yards",
  ry: "rushing yards",
  cy: "receiving yards",
  rc: "receptions",
  pc: "completions",
  rr: "rushing + receiving yards",
  pr: "passing + rushing yards",
};

/** The NFL season a date belongs to: January and February games count for the year before. */
export const nflSeasonOf = (now = new Date()) =>
  now.getUTCMonth() >= 6 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;

/** This game in the file, still to come or already played (same teams, within two days). */
export function quarterGame(
  file: QuarterFile | null | undefined,
  away: string,
  home: string,
  when: string,
): QuarterGame | undefined {
  return [...(file?.games ?? []), ...Object.values(file?.past ?? {})].find(
    (g) =>
      g.away === away &&
      g.home === home &&
      Math.abs(Date.parse(g.commence) - Date.parse(when || g.commence)) < 2 * 86_400_000,
  );
}

export function useQuarterModel(season: number) {
  return useQuery({
    queryKey: ["nfl-quarter-model", season],
    queryFn: () => fetchJson<QuarterFile>(`${RAW}/quarters-${season}.json`),
    staleTime: 10 * 60_000,
    retry: 1,
  });
}

/** Passing yards unders among the quarter picks: tracked as their own lead. Backtest at first prices, 2025-26. */
export const PASS_UNDERS = {
  name: "QB passing yards under in a quarter or half, our picks",
  past: [42, 22, 24.4],
};

export function passUnders(file: QuarterFile | null | undefined) {
  const picks = (file?.picks ?? []).filter((p) => p.stat === "py" && p.side === "under");
  const count = (r: QuarterPick["result"]) => picks.filter((p) => p.result === r).length;
  return {
    wins: count("win"),
    losses: count("loss"),
    units: picks.reduce((sum, p) => sum + (p.units ?? 0), 0),
    open: picks.filter((p) => !p.result),
  };
}
