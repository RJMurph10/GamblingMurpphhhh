/**
 * Player grades (props-site ranks/<league>/<season>.json, written by scripts/ranks every morning): 72 is
 * the average regular at the position, about 82 one step above, 89 two, 94 three.
 */
import { useQuery } from "@tanstack/react-query";

const RAW = "https://raw.githubusercontent.com/RJMurph10/GamblingMurpphhhh/props-site/ranks";

export type RankLeague =
  "nfl" | "cfb" | "nba" | "wnba" | "cbb" | "wcbb" | "nhl" | "mlb" | "pll" | "nll" | "clax";

/** id, name, team, position, grade (null: too little playing time), games, stats in the position's column order. */
export type RankRow = [string, string, string, string, number | null, number, string[]];

export interface RankFile {
  league: RankLeague;
  season: string;
  label: string;
  updated: string;
  /** Position tabs: [code, name]. */
  positions: [string, string][];
  /** Stat columns by position. */
  cols: Record<string, string[]>;
  note: string;
  /** Team names by the code the rows use. */
  teams?: Record<string, string>;
  /** Best grade first; ungraded players last. */
  players: RankRow[];
}

export interface RankedPlayer {
  id: string;
  name: string;
  team: string;
  teamName: string;
  pos: string;
  grade: number | null;
  gp: number;
  stats: string[];
  /** Place among the graded players shown (all, or his position); 0 when ungraded. */
  rank: number;
}

const plain = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9 ]/g, "");

/** A stat as a number for sorting: "25-26" by its first number, "—" last. */
export const statNumber = (s: string | undefined) => {
  const m = s?.match(/[+-]?\d*\.?\d+/);
  return m ? Number(m[0]) : -Infinity;
};

/** Stats where the smallest number is the best one. */
const LOW_IS_BEST = /^(ERA|WHIP|GAA)$|allowed$/i;

/**
 * The rows of one tab: "ALL" or a position, ranked by grade within it. A search keeps each player's place.
 * `sort` is a stat column of the position (its number, best first).
 */
export function rankRows(
  file: RankFile,
  pos: string,
  search = "",
  sort: number | null = null,
): RankedPlayer[] {
  let place = 0;
  const words = plain(search).split(/\s+/).filter(Boolean);
  const rows = file.players
    .filter((p) => pos === "ALL" || p[3] === pos)
    .map((p) => ({
      id: p[0],
      name: p[1],
      team: p[2],
      teamName: file.teams?.[p[2]] ?? p[2],
      pos: p[3],
      grade: p[4],
      gp: p[5],
      stats: p[6],
      rank: p[4] == null ? 0 : ++place,
    }))
    .filter((p) => {
      const text = plain(`${p.name} ${p.team} ${p.teamName}`);
      return words.every((w) => text.includes(w));
    });
  if (sort == null) return rows;
  const low = LOW_IS_BEST.test(file.cols[pos]?.[sort] ?? "");
  const value = (p: RankedPlayer) => {
    const v = statNumber(p.stats[sort]);
    return low && Number.isFinite(v) ? -v : v;
  };
  return [...rows].sort((a, b) => value(b) - value(a) || (b.grade ?? 0) - (a.grade ?? 0));
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(String(res.status));
  return (await res.json()) as T;
}

/** Every league's graded seasons, newest first: [season, label]. */
export const useRankSeasons = (league: RankLeague) =>
  useQuery({
    queryKey: ["rank-seasons"],
    queryFn: () => getJson<Record<string, [string, string][]>>(`${RAW}/index.json`),
    staleTime: 60 * 60_000,
    select: (d) => d[league] ?? [],
  });

export const useRanks = (league: RankLeague, season: string | undefined) =>
  useQuery({
    queryKey: ["ranks", league, season],
    queryFn: () => getJson<RankFile>(`${RAW}/${league}/${season}.json`),
    enabled: !!season,
    staleTime: 60 * 60_000,
  });
