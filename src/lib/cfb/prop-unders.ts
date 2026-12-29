/**
 * College football prop unders, browser-safe types for props-site cfb/prop-unders-<season>.json
 * (scripts/cfb/prop-unders.mjs): the under on QB passing or receiving when a player's season average is 20%+
 * below the line, 4+ games, under −160 or better. Tracked, not a ★ yet: two of its three seasons were graded
 * at assumed prices.
 */

/** [wins, losses, pushes, units] at 1 unit a bet */
export type UndersRecord = [number, number, number, number];

/** [date, gameId, game, player, team, market, closing line, under price, season average, actual, result] */
export type UndersPick = [
  string,
  string,
  string,
  string,
  string,
  string,
  number,
  number,
  number,
  number,
  "win" | "loss" | "push",
];

export interface PostedUnder {
  id: string;
  date: string;
  game: string;
  player: string;
  team: string;
  market: string;
  avg: number;
  games: number;
  /** when it first qualified: the bet as posted */
  first: { at: string; line: number; under: number; book: string | null };
  line: number;
  under: number | null;
  live: boolean;
  best: [number, string] | null;
  actual?: number | null;
  result?: "win" | "loss" | "push" | "void" | null;
}

export interface PropUndersFile {
  season: string;
  updated: string;
  rule: { gap: number; minGames: number; worstPrice: number };
  /** the season replayed at each game's closing line */
  record: UndersRecord;
  /** picks posted before kickoff, at the line and price when first posted */
  live: UndersRecord;
  picks: UndersPick[];
  posted: PostedUnder[];
}
