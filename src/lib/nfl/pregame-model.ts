/**
 * GamblingNFL pregame model for upcoming NFL games (Markets tab): the chance each team wins, and how
 * likely every final margin and every final total is, built only from free nflverse data, not ESPN.
 * Research: claude/nfl-pregame-model.md.
 *
 * - Win chance: the betting market's moneyline with the bookmaker's margin taken out ("no-vig").
 *   On 2,655 games (2017-2026) it scored a log loss of 0.607 and picked 67.0% of winners;
 *   ESPN's Matchup Predictor on the same games: 0.628 and 64.3%. The market beat ESPN in 9 of 10
 *   seasons. Nothing added on top (score ratings, rest, division games) beat it.
 * - Margin and total: historical outcome tables by line (src/data/nfl/pregame-outcomes.json, built
 *   by scripts/nfl/pregame_outcomes.py), with key numbers (3, 7, 41, 44 …) kept, balanced to 50/50 at
 *   the posted line (nothing tested beat the market there). They show pushes, alternate lines and
 *   the shape of the outcomes.
 * - No line posted yet (nflverse lists lines about 10 days out): a projected spread and total from
 *   past closing lines (team ratings that move 30% / 40% toward each new line). On games where the
 *   real line was later posted, the projected spread missed it by 2.5 points on average and the
 *   projected total by 1.9; its win chances scored 0.629 vs ESPN's final pregame 0.627.
 *
 * Pure functions (browser- and server-safe), no network.
 */

import type { PregameLines } from "../shared/pregame";

export {
  balance,
  noVigHome,
  outcomes,
  pregameView,
  split,
  type Outcome,
  type OutcomeTables,
  type PregameView,
} from "../shared/pregame";

/** One upcoming game's current lines from nflverse's games file. */
export interface PregameLine extends PregameLines {
  espnId: number;
  week: number;
  /** Team abbreviations (site spelling). */
  home: string;
  away: string;
  neutral: boolean;
  /** Points the HOME team is favored by (negative = home is the underdog). */
  homeFavoredBy: number | null;
  total: number | null;
  homeMoneyline: number | null;
  awayMoneyline: number | null;
}

/** Team ratings from past closing lines, for games with no line posted yet. */
export interface PregameRatings {
  /** Points of spread each team is worth against an average team at a neutral site. */
  spread: Record<string, number>;
  /** Home-field edge in points. */
  homeField: number;
  /** League-average closing total and each team's points of total above it. */
  totalMean: number;
  total: Record<string, number>;
}

/** A finished game with its closing lines (enough of nflverse's row to rate teams). */
export interface RatedGame {
  season: number;
  week: number;
  home: string;
  away: string;
  neutral?: boolean;
  homeFavoredBy: number | null;
  total: number | null;
}

export const PREGAME_SETTINGS = {
  /** Share of each new closing spread's surprise a team's rating takes on. */
  spreadStep: 0.3,
  /** Share of a rating carried into the next season. */
  spreadCarry: 0.85,
  homeField: 1.5,
  totalStep: 0.4,
  totalCarry: 0.7,
  /** How fast the league-average total follows the lines. */
  totalMeanStep: 0.05,
  totalStart: 43,
} as const;

/** Walks the past closing lines in order and returns each team's current rating. */
export function rateTeams(games: RatedGame[], s = PREGAME_SETTINGS): PregameRatings {
  const spread: Record<string, number> = {};
  const total: Record<string, number> = {};
  let totalMean: number = s.totalStart;
  let season: number | null = null;
  const sorted = [...games].sort((a, b) => a.season - b.season || a.week - b.week);
  for (const g of sorted) {
    if (g.season !== season) {
      if (season !== null) {
        for (const t in spread) spread[t] *= s.spreadCarry;
        for (const t in total) total[t] *= s.totalCarry;
      }
      season = g.season;
    }
    const sh = spread[g.home] ?? 0;
    const sa = spread[g.away] ?? 0;
    if (g.homeFavoredBy != null) {
      const hf = g.neutral ? 0 : s.homeField;
      const err = g.homeFavoredBy - (sh - sa + hf);
      spread[g.home] = sh + s.spreadStep * err;
      spread[g.away] = sa - s.spreadStep * err;
    }
    if (g.total != null) {
      const th = total[g.home] ?? 0;
      const ta = total[g.away] ?? 0;
      const err = g.total - (totalMean + th + ta);
      total[g.home] = th + (s.totalStep * err) / 2;
      total[g.away] = ta + (s.totalStep * err) / 2;
      totalMean += s.totalMeanStep * err;
    }
  }
  return { spread, homeField: s.homeField, totalMean, total };
}

/** Projected lines for a matchup with no line posted, rounded to the half point like a real line. */
export function projectLines(
  r: PregameRatings,
  home: string,
  away: string,
  neutral = false,
): { homeFavoredBy: number; total: number } {
  const half = (x: number) => Math.round(x * 2) / 2;
  return {
    homeFavoredBy: half(
      (r.spread[home] ?? 0) - (r.spread[away] ?? 0) + (neutral ? 0 : r.homeField),
    ),
    total: half(r.totalMean + (r.total[home] ?? 0) + (r.total[away] ?? 0)),
  };
}
