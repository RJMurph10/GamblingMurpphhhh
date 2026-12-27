/**
 * ★ NBA rebound unders, browser-safe: the same rule as scripts/line-history/nba-reb-stars.mjs (keep the two
 * in step). The daily props job replays the season, grades every ★ pick at DraftKings' opening line, and
 * saves each player's projection inputs to props-site/nba/reb-stars-<season>.json; the props page stars
 * today's lines from those inputs.
 *
 * Projection = (0.6 × season rebounds per minute + 0.4 × last-10 rebounds per minute) × recent minutes
 * (exponentially weighted, half-life 5 games), from this season's games only. ★ when it's 10%+ below the
 * line, he has 8+ games, and the under is priced −160 or better. Strong ones: isRebStrong.
 *
 * Every regular-season opening line 2022-23 to Dec 21, 2026: 9,673 bets, +4.5%; ★★ 3,208 bets, +8.0%; the rest
 * 6,465, +2.8%. ★ overall and ★★ were both positive in all five seasons.
 */
export const REB_STAR_EDGE = 0.1;
export const REB_STAR_MIN_GAMES = 8;
export const REB_STAR_WORST_PRICE = -160;
export const REB_STAR_STRONG_PRICE = -110;

/** [season reb/min, last-10 reb/min | null, weighted minutes, games] */
export type RebInputs = [number, number | null, number, number];

/** [date, gameId, game, player, team, opening line, under price, projection, rebounds, result] */
export type RebStarPick = [
  string,
  string,
  string,
  string,
  string,
  number,
  number | null,
  number,
  number,
  "win" | "loss" | "push",
];

export interface RebStarsFile {
  season: string;
  updated: string;
  rule: { edge: number; minGames: number; worstPrice: number; strongPrice?: number };
  /** wins, losses, pushes, units (1u at the listed price) */
  record: [number, number, number, number];
  /** the ★★ part of the record (unders at −110 or better) */
  strong?: [number, number, number, number];
  picks: RebStarPick[];
  inputs: Record<string, RebInputs>;
}

/** One of today's ★ picks (scripts/line-history/nba-reb-slate.mjs, refreshed every hour). */
export interface RebSlatePick {
  id: string;
  date: string;
  game: string;
  player: string;
  playerId: string;
  team: string;
  proj: number;
  /** when it first qualified, with the line and under price then: the bet as posted */
  first: { at: string; line: number; under: number };
  /** the line and under price now */
  line: number;
  under: number | null;
  /** still a ★ at the line and price now */
  live: boolean;
  /** the best under across DraftKings, FanDuel, BetMGM and Caesars in the morning pull: [line, price, book] */
  best?: [number, number, string] | null;
}
export interface RebSlateFile {
  updated: string;
  picks: RebSlatePick[];
}

/**
 * The strong rebound unders: a line of 4.5 or 5.5, or a projection 30%+ below the line. Each was the best cut on
 * 2022-23 and 2023-24, and both held in every season since: 2,452-1,623 (+10.6%) in all. The rest are 1,870-1,575
 * (+1.1%). They replaced the price of −110 as the strong tier on December 26, 2026 (research/roi/three_stars_all.md).
 */
export const REB_STRONG_GAP = 0.3;
export const isRebStrong = (line: number, proj: number) =>
  line === 4.5 || line === 5.5 || (line - proj) / Math.max(1, line) >= REB_STRONG_GAP;

export const rebProjection = (x: RebInputs) => (0.6 * x[0] + 0.4 * (x[1] ?? x[0])) * x[2];

/** ★ for a rebounds line: projection 10%+ below it, 8+ games, under priced −160 or better. */
export function isRebStar(
  x: RebInputs | undefined,
  line: number,
  under?: string | number | null,
): boolean {
  const price = Number(under);
  if (!x || x[3] < REB_STAR_MIN_GAMES || !(line > 0)) return false;
  if (!Number.isFinite(price) || price === 0 || price < REB_STAR_WORST_PRICE) return false;
  return (rebProjection(x) - line) / Math.max(1, line) <= -REB_STAR_EDGE;
}
