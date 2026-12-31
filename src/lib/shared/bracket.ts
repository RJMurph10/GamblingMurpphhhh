/**
 * March Madness brackets. scripts/bracket/bracket.py fills them in and saves src/data/shared/brackets.json; the
 * page only reads and grades them. Teams sit in bracket order, so slot i of a round is played by the winners of
 * slots 2i and 2i+1 of the round before.
 */
export const VERSIONS = ["safe", "balanced", "upsets"] as const;
export type Version = (typeof VERSIONS)[number];
export type BracketLeague = "cbb" | "wcbb";

export interface BracketEntry {
  /** ESPN team id, school, seed. */
  teams: [string, string, number][];
  /** 63 winners, round by round, as places in `teams`. */
  picks: Record<Version, number[]>;
  /** Percent chance each team gets through each round. */
  reach: number[][];
  /** Who really won, once it's over. */
  results?: number[];
  /** Points for picking the better seed every time (coin flips between equal seeds). */
  favorites?: number;
}
export interface BracketData {
  past: Record<string, BracketEntry>;
  now: Record<string, { day: string; teams: [string, string, number][] }>;
}

export const MAX_POINTS = 1920;
const VALUE = [10, 20, 40, 80, 160, 320];
export const roundStart = (round: number) => 64 - (64 >> round);
const roundOf = (slot: number) => VALUE.findIndex((_, r) => slot < roundStart(r + 1));

export const pointsOf = (picks: number[], results: number[]) =>
  picks.reduce((sum, t, i) => sum + (t === results[i] ? VALUE[roundOf(i)]! : 0), 0);

/** The two teams a bracket has in a game: the round-one pair, then its own winners. */
export function pairOf(picks: number[], round: number, i: number): [number, number] {
  if (round === 0) return [2 * i, 2 * i + 1];
  const s = roundStart(round - 1) + 2 * i;
  return [picks[s]!, picks[s + 1]!];
}

/** Right, wrong or not known yet: did this team really win its game in this round? */
export const advanced = (e: BracketEntry, round: number, team: number): boolean | null =>
  e.results ? e.results.slice(roundStart(round), roundStart(round + 1)).includes(team) : null;

export const finalFour = (picks: number[]) => picks.slice(roundStart(3), roundStart(4));

export const leagueKey = (league: BracketLeague) => (league === "cbb" ? "m" : "w");

/** The years on file, newest first. */
export const yearsOf = (data: BracketData, league: BracketLeague) =>
  Object.keys(data.past)
    .filter((k) => k[0] === leagueKey(league))
    .map((k) => Number(k.slice(1)))
    .sort((a, b) => b - a);

export interface VersionRecord {
  points: number;
  champions: number;
  finalFour: number;
  years: number;
}

/** How a version did over every finished tournament. */
export function recordOf(
  data: BracketData,
  league: BracketLeague,
  version: Version,
): VersionRecord {
  const done = yearsOf(data, league)
    .map((y) => data.past[leagueKey(league) + y]!)
    .filter((e) => e.results);
  const sum = (f: (e: BracketEntry) => number) => done.reduce((s, e) => s + f(e), 0);
  return {
    years: done.length,
    points: sum((e) => pointsOf(e.picks[version], e.results!)) / Math.max(1, done.length),
    champions: sum((e) => Number(e.picks[version][62] === e.results![62])),
    finalFour: sum(
      (e) => finalFour(e.picks[version]).filter((t) => finalFour(e.results!).includes(t)).length,
    ),
  };
}

export const favoritesAverage = (data: BracketData, league: BracketLeague) => {
  const f = yearsOf(data, league)
    .map((y) => data.past[leagueKey(league) + y]!.favorites)
    .filter((n): n is number => n != null);
  return f.reduce((a, b) => a + b, 0) / Math.max(1, f.length);
};
