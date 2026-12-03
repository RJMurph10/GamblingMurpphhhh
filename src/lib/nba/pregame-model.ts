/**
 * GamblingNFL pregame model for upcoming NBA games (Markets tab). Research: claude/nba-pregame-model.md.
 *
 * - Win chance: the books' moneylines with the bookmaker's margin taken out (no-vig). On 5,554 games
 *   (2022-23 to 2026-27) the no-vig closing moneyline scored a log loss of 0.592 and picked 68.2% of
 *   winners; ESPN's Matchup Predictor scored 0.606 and 67.5%, and was worse in all 5 seasons.
 * - Lines: every book's lines (props-site best-lines/nba.json: The Odds API and SportsGameOdds pulls),
 *   the median across books.
 * - Margin and total: outcome tables by line (src/data/nba/pregame-outcomes.json, built by
 *   scripts/nba/pregame_outcomes.py), balanced 50/50 at the posted line. No ties.
 * - No line posted yet: a projected spread and total from past closing lines (team ratings that move
 *   30% / 40% toward each new line), with 2 points against a team on the second night of a
 *   back-to-back. On 2023-24 to 2026-27 its win chances scored 0.5954 vs ESPN's final pregame 0.5947;
 *   it missed the real spread by 2.2 points and the real total by 3.1 on average.
 *
 * Pure functions (browser- and server-safe), no network.
 */
import { nameMatch } from "../shared/best-lines";
import { noVigHome, type PregameLines } from "../shared/pregame";

const median = (xs: number[]) => {
  const v = [...xs].sort((a, b) => a - b);
  const m = v.length >> 1;
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
};

export const NBA_PREGAME_SETTINGS = {
  spreadStep: 0.3,
  spreadCarry: 0.7,
  homeField: 2.0,
  /** Points against a team playing the second night of a back-to-back. */
  backToBack: 2.0,
  totalStep: 0.4,
  totalCarry: 0.6,
  totalMeanStep: 0.03,
  totalStart: 225,
} as const;

/** A finished game with its closing lines (the saved nba-lines files). */
export interface NbaRatedGame {
  /** Season label, e.g. "2026-27". */
  season: string;
  /** ISO tip-off. */
  date: string;
  home: string;
  away: string;
  neutral?: boolean;
  homeFavoredBy: number | null;
  total: number | null;
}

export interface NbaPregameRatings {
  spread: Record<string, number>;
  homeField: number;
  backToBack: number;
  totalMean: number;
  total: Record<string, number>;
}

const DAY = 86_400_000;

/** Walks the past closing lines in order and returns each team's current rating. */
export function rateNbaTeams(games: NbaRatedGame[], s = NBA_PREGAME_SETTINGS): NbaPregameRatings {
  const spread: Record<string, number> = {};
  const total: Record<string, number> = {};
  const lastGame: Record<string, number> = {};
  let totalMean: number = s.totalStart;
  let season: string | null = null;
  const sorted = [...games].sort((a, b) => a.date.localeCompare(b.date));
  for (const g of sorted) {
    if (g.season !== season) {
      if (season !== null) {
        for (const t in spread) spread[t] *= s.spreadCarry;
        for (const t in total) total[t] *= s.totalCarry;
      }
      season = g.season;
    }
    const t = Date.parse(g.date);
    const b2b = (team: string) =>
      lastGame[team] != null && t - lastGame[team] < 1.5 * DAY ? 1 : 0;
    const hf = (g.neutral ? 0 : s.homeField) + s.backToBack * (b2b(g.away) - b2b(g.home));
    lastGame[g.home] = t;
    lastGame[g.away] = t;
    const sh = spread[g.home] ?? 0;
    const sa = spread[g.away] ?? 0;
    if (g.homeFavoredBy != null) {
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
  return { spread, homeField: s.homeField, backToBack: s.backToBack, totalMean, total };
}

/** Projected lines for a matchup with no line posted, rounded to the half point like a real line. */
export function projectNbaLines(
  r: NbaPregameRatings,
  home: string,
  away: string,
  opts: { neutral?: boolean; homeBackToBack?: boolean; awayBackToBack?: boolean } = {},
): { homeFavoredBy: number; total: number } {
  const half = (x: number) => Math.round(x * 2) / 2;
  const b2b = (opts.awayBackToBack ? 1 : 0) - (opts.homeBackToBack ? 1 : 0);
  return {
    homeFavoredBy: half(
      (r.spread[home] ?? 0) -
        (r.spread[away] ?? 0) +
        (opts.neutral ? 0 : r.homeField) +
        r.backToBack * b2b,
    ),
    total: half(r.totalMean + (r.total[home] ?? 0) + (r.total[away] ?? 0)),
  };
}

/** One book's game lines (best-lines file): spread [home point, prices], total, moneyline [home, away]. */
export interface NbaBookLine {
  key: string;
  spread: [number, number | null, number | null] | null;
  total: [number, number | null, number | null] | null;
  ml?: [number, number] | null;
}

/** The median line across books (home perspective). Null when no book lists anything. */
export function consensusLines(books: NbaBookLine[]): (PregameLines & { books: number }) | null {
  const spreads = books.filter((b) => b.spread).map((b) => b.spread![0]);
  const totals = books.filter((b) => b.total).map((b) => b.total![0]);
  const mls = books.filter((b) => b.ml && b.ml[0] != null && b.ml[1] != null);
  if (!spreads.length && !totals.length && !mls.length) return null;
  const half = (x: number) => Math.round(x * 2) / 2;
  // win chance: the median of each book's no-vig chance (American odds can't be averaged near even);
  // the moneylines shown are the book closest to it
  const fair = mls.map((b) => ({ b, p: noVigHome(b.ml![0], b.ml![1])! }));
  const homeWin = fair.length ? median(fair.map((f) => f.p)) : null;
  const shown =
    homeWin == null
      ? null
      : fair.reduce((a, f) => (Math.abs(f.p - homeWin) < Math.abs(a.p - homeWin) ? f : a)).b;
  return {
    // the file's spread is the home team's point (-6.5 = home favored by 6.5)
    homeFavoredBy: spreads.length ? -half(median(spreads)) : null,
    total: totals.length ? half(median(totals)) : null,
    homeMoneyline: shown ? shown.ml![0] : null,
    awayMoneyline: shown ? shown.ml![1] : null,
    homeWin,
    books: Math.max(spreads.length, totals.length, mls.length),
  };
}

/** The books name a team in full ("Los Angeles Clippers"); ESPN may not ("LA Clippers"). */
export const sameTeam = (bookName: string, t: { name: string; nickname?: string }) =>
  nameMatch(bookName, t.name) >= 0.6 ||
  (!!t.nickname && bookName.toLowerCase().endsWith(` ${t.nickname.toLowerCase()}`));
