/**
 * "All lines" for every league (the Markets tab): one saved file per game with every book's full-game
 * spread / moneyline / total (props-site markets/<league>/games/<file>.json, written by
 * scripts/line-history/save-market-games.mjs from the SportsGameOdds and Odds API pulls). The NFL's also
 * hold halves, quarters, team totals and specials.
 */
import { nameMatch } from "@/lib/shared/best-lines";
import type { FullBookLine, LineGame, LineIndexRow } from "@/lib/nfl/more-markets";

export const LINE_LEAGUES = ["nfl", "cfb", "nba", "cbb", "wcbb", "nhl", "wnba"] as const;
export type LineLeague = (typeof LINE_LEAGUES)[number];

/** ESPN's sport / league path, for a finished game's own opening and closing lines (its odds feed). */
export const ESPN_PATH: Record<LineLeague, string> = {
  nfl: "football/leagues/nfl",
  cfb: "football/leagues/college-football",
  nba: "basketball/leagues/nba",
  cbb: "basketball/leagues/mens-college-basketball",
  wcbb: "basketball/leagues/womens-college-basketball",
  nhl: "hockey/leagues/nhl",
  wnba: "basketball/leagues/wnba",
};

/** The first day each league's every-book lines were saved (for "no lines were saved" notes). */
export const SAVED_FROM: Record<LineLeague, string | null> = {
  nfl: "November 14, 2026",
  cfb: null,
  nba: "November 11, 2026",
  cbb: "November 6, 2026",
  wcbb: "November 6, 2026",
  nhl: null,
  wnba: null,
};

/**
 * The index row for a game: both teams match (0.6+ of the shorter name's words) and the start is within
 * 6 hours. `flipped` when the books list the teams the other way round (a neutral-site college game).
 */
/** ESPN's short forms the books spell out ("LA Clippers" → "Los Angeles Clippers"). */
const spellOut = (name: string) => name.replace(/^LA\b/, "Los Angeles");

export function findLineRow(
  index: LineIndexRow[],
  home: string,
  away: string,
  when: string,
): { row: LineIndexRow; flipped: boolean } | null {
  return findLineRows(index, home, away, when)[0] ?? null;
}

/**
 * Every index row for a game, best match first. A college game can have two: The Rundown's (full names,
 * main lines) and SportsGameOdds' (school names, plus halves, quarters and team totals).
 */
export function findLineRows(
  index: LineIndexRow[],
  home: string,
  away: string,
  when: string,
): { row: LineIndexRow; flipped: boolean }[] {
  const t = Date.parse(when);
  home = spellOut(home);
  away = spellOut(away);
  const out: { row: LineIndexRow; flipped: boolean; score: number }[] = [];
  for (const r of index) {
    if (Math.abs(Date.parse(r.commence) - t) > 6 * 3_600_000) continue;
    const straight = Math.min(nameMatch(r.home, home), nameMatch(r.away, away));
    const swapped = Math.min(nameMatch(r.home, away), nameMatch(r.away, home));
    const score = Math.max(straight, swapped);
    if (score >= 0.6) out.push({ row: r, flipped: swapped > straight, score });
  }
  return out.sort((a, b) => b.score - a.score).map(({ row, flipped }) => ({ row, flipped }));
}

/**
 * Two saves of one game as one: the first's books, plus any book only the other has; the other's halves,
 * quarters and specials when the first has none.
 */
export function mergeLineGames(a: LineGame, b: LineGame): LineGame {
  const keys = new Set(a.books.map((x) => x.key));
  const openKeys = new Set(a.open.books.map((x) => x.key));
  return {
    ...a,
    books: [...a.books, ...b.books.filter((x) => !keys.has(x.key))],
    mk: a.mk.length ? a.mk : b.mk,
    open: {
      ...a.open,
      books: [...a.open.books, ...b.open.books.filter((x) => !openKeys.has(x.key))],
      mk: a.open.mk.length ? a.open.mk : b.open.mk,
    },
  };
}

/** One book's lines with home and away swapped. */
export const flipBook = (b: FullBookLine): FullBookLine => ({
  key: b.key,
  spread: b.spread ? [-b.spread[0], b.spread[2], b.spread[1]] : null,
  total: b.total,
  ml: b.ml ? [b.ml[1], b.ml[0]] : null,
});

/** A saved game with home and away swapped (full-game lines only: other leagues save nothing else). */
export const flipGame = (g: LineGame): LineGame => ({
  ...g,
  home: g.away,
  away: g.home,
  full: g.full ? [g.full[0] == null ? null : -g.full[0], g.full[1]] : null,
  books: g.books.map(flipBook),
  mk: [],
  open: { ...g.open, books: g.open.books.map(flipBook), mk: [] },
});
