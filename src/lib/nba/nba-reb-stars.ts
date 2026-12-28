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
 * At the last line before the game, from books whose saved lines check out (research/props/clean_lines.md), 2022-23
 * to Dec 22, 2026: strong ones 1,561-1,086, +8.2% (1,482-1,021, +8.6% without minutes-down players); the rest 1,139-1,033, −2.0%, so they lost their ★ on Dec 28, 2026.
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
 * The strong rebound unders: a line of 4.5 or 5.5, or a projection 30%+ below the line. The only ones with a ★. They replaced the price of −110 as the strong tier on December 26, 2026 (research/roi/three_stars_all.md).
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
