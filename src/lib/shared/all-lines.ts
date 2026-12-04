/**
 * "All lines" for every league (the Markets tab): one saved file per game with every book's full-game
 * spread / moneyline / total (props-site markets/<league>/games/<file>.json, written by
 * scripts/line-history/save-market-games.mjs from the SportsGameOdds and Odds API pulls). The NFL's also
 * hold halves, quarters, team totals and specials.
 */
import { nameMatch } from "@/lib/shared/best-lines";
import type { FullBookLine, LineGame, LineIndexRow } from "@/lib/nfl/more-markets";

export const LINE_LEAGUES = ["nfl", "cfb", "nba", "cbb", "wcbb", "nhl"] as const;
export type LineLeague = (typeof LINE_LEAGUES)[number];

/** ESPN's sport / league path, for a finished game's own opening and closing lines (its odds feed). */
export const ESPN_PATH: Record<LineLeague, string> = {
  nfl: "football/leagues/nfl",
  cfb: "football/leagues/college-football",
  nba: "basketball/leagues/nba",
  cbb: "basketball/leagues/mens-college-basketball",
  wcbb: "basketball/leagues/womens-college-basketball",
  nhl: "hockey/leagues/nhl",
};

/** The first day each league's every-book lines were saved (for "no lines were saved" notes). */
export const SAVED_FROM: Record<LineLeague, string | null> = {
  nfl: "November 14, 2026",
  cfb: null,
  nba: "November 11, 2026",
  cbb: "November 6, 2026",
  wcbb: "November 6, 2026",
  nhl: null,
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
  const t = Date.parse(when);
  home = spellOut(home);
  away = spellOut(away);
  let out: { row: LineIndexRow; flipped: boolean } | null = null;
  let best = 0;
  for (const r of index) {
    if (Math.abs(Date.parse(r.commence) - t) > 6 * 3_600_000) continue;
    const straight = Math.min(nameMatch(r.home, home), nameMatch(r.away, away));
    const swapped = Math.min(nameMatch(r.home, away), nameMatch(r.away, home));
    const score = Math.max(straight, swapped);
    if (score >= 0.6 && score > best) {
      out = { row: r, flipped: swapped > straight };
      best = score;
    }
  }
  return out;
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
