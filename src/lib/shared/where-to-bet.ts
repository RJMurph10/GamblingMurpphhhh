/**
 * Which sportsbook to place a pick at: the best price right now for the pick's side, from the prop boards
 * (props-site <league>/upcoming.json). Many books post only "220+" (an over) and no under, so a pick never
 * names a book that doesn't take its side.
 */
import type { ShopRequest } from "./best-lines";
import { knownBooks } from "./books";
import { propKey } from "./model-props";
import type { BestSides, UpcomingPropGame } from "./prop-history.server";

export const PROP_LEAGUES = ["nba", "nfl", "nhl", "mlb", "wnba", "cfb"] as const;
export type PropBoardLeague = (typeof PROP_LEAGUES)[number];

export interface PropBet {
  player: string;
  market: string;
  side: "over" | "under";
  line: number;
}
export interface Where {
  book: string;
  /** Every book with this price, `book` first. */
  books: string[];
  line: number;
  price: number;
  /** A better number than the pick's own, at another book for about the same price. */
  better?: Omit<Where, "book" | "better">;
}

/** A prop's best book now, "none" when his line is up but no book takes that side, null when we can't tell. */
export type PropWhere = Where | "none" | null;

/** Short tags on the saved boards. */
const TAGS: Record<string, string> = {
  FD: "FanDuel",
  MGM: "BetMGM",
  CZR: "Caesars",
  theScore: "theScore Bet",
  FAN: "Fanatics",
  HR: "Hard Rock Bet",
  "365": "bet365",
};
/** A saved tag's full name. */
export const bookName = (tag: string) => TAGS[tag] ?? tag;
const who = (name: string) => propKey("", name);

const pays = (p: number) => (p > 0 ? p / 100 : 100 / -p);

/**
 * One side's best price and every book that has it: the best across the big books, with the board's own price
 * (DraftKings', or the tagged book's) beside it when it's the same, or instead when it's better.
 */
export function bestSide(
  own: number | null | undefined,
  tag: string | undefined,
  best: BestSides | undefined,
  side: "over" | "under",
): { price: number; books: string[] } | null {
  const [price, book, tied] =
    side === "over" ? [best?.[0], best?.[1], best?.[4]] : [best?.[2], best?.[3], best?.[5]];
  const mine = own != null ? [tag ? bookName(tag) : "DraftKings"] : [];
  const theirs = tied ?? (book ? [book] : []);
  const list = (b: string[]) => (knownBooks(b).length ? knownBooks(b) : b);
  if (price == null || !theirs.length)
    return own == null ? null : { price: own, books: list(mine) };
  const gap = own == null ? -1 : pays(own) - pays(price);
  if (gap > 1e-9) return { price: own!, books: list(mine) };
  return { price, books: list(gap > -1e-9 ? [...mine, ...theirs] : theirs) };
}

/**
 * The best price on a prop's side. Same line first, then a saved alternate over ("220+" is over 219.5),
 * then wherever the main line has moved to. `when` picks the right game when a player has two on the board.
 */
export function whereProp(
  games: UpcomingPropGame[] | null | undefined,
  bet: PropBet,
  when?: string,
): PropWhere {
  if (!games?.length) return null;
  const me = who(bet.player);
  for (const g of games) {
    if (when && Math.abs(Date.parse(g.date) - Date.parse(when)) > 12 * 3_600_000) continue;
    const row = g.props.find((r) => r[2] === bet.market && who(r[0]) === me);
    if (!row) continue;
    const key = `${row[0]}|${row[2]}`;
    const line = row[3];
    const best = bestSide(row[bet.side === "over" ? 4 : 5], g.bk?.[key], g.bp?.[key], bet.side);
    const main: Where | null = best && { book: best.books[0], line, ...best };
    const alt = g.bn?.[key]?.[bet.side === "over" ? 0 : 1];
    const other = alt && { line: alt[0], price: alt[1], books: alt[2] };
    const gain = other ? (bet.side === "over" ? bet.line - other.line : other.line - bet.line) : -1;
    if (main && main.line === bet.line)
      return other && gain > 0 ? { ...main, better: other } : main;
    // the board has moved to a worse number, but another book still has the pick's (or a better one)
    if (other && gain >= 0 && (!main || isWorse(bet, main)))
      return { book: other.books[0], ...other };
    if (bet.side === "over") {
      const rung = row[7]?.find((r) => r[0] === bet.line);
      if (rung) {
        const book = rung[2] ?? "DraftKings";
        return { book, books: [book], line: rung[0], price: rung[1] };
      }
    }
    return main ?? "none";
  }
  return null;
}

/** Now a worse number than the pick's: a lower one for an under, a higher one for an over. */
export const isWorse = (bet: PropBet, w: Where) =>
  bet.side === "over" ? w.line > bet.line : w.line < bet.line;

/** The worst price a pick's note says to take ("pass below 2.5 or past −161"), or null when it names none. */
export function limitOf(note: string | undefined): number | null {
  const m = note?.match(/\bpast ([+−-])(\d+)/);
  return m ? (m[1] === "+" ? 1 : -1) * Number(m[2]) : null;
}
/** A price that pays less than the pick's limit. */
export const pastLimit = (price: number, limit: number | null | undefined) =>
  limit != null && pays(price) < pays(limit) - 1e-9;

/** A top bet's prop, from its key ("nba|<day>|<player>|<market>|<side>") and text ("Under 6.5 rebounds"). */
export function propOf(b: { key: string; player?: string; text: string }): PropBet | null {
  if (!b.player) return null;
  const [, , , market, side] = b.key.split("|");
  const line = Number(b.text.match(/^(?:Over|Under) (\d+(?:\.\d+)?)/)?.[1]);
  return market && (side === "over" || side === "under") && Number.isFinite(line)
    ? { player: b.player, market, side, line }
    : null;
}

/** A game bet written "Under 41.5", "IND +7.5" or "IND ML" as a request for every book's number. */
export function shopOf(
  text: string,
  team: string | undefined,
  home: { abbr: string; name: string },
  away: { abbr: string; name: string },
): ShopRequest | null {
  const names = { home: home.name, away: away.name };
  const total = text.match(/^(over|under) \d+(\.\d+)?(?= *(?:\(|·|$))/i);
  if (total) return { ...names, market: "total", side: total[1].toLowerCase() as "over" | "under" };
  const side = team === home.abbr ? "home" : team === away.abbr ? "away" : null;
  if (!side) return null;
  const rest = text.startsWith(`${team} `) ? text.slice(team!.length + 1) : text;
  if (/^(ML|moneyline)\b/i.test(rest)) return { ...names, market: "moneyline", side };
  return /^([+\-−]\d|PK\b)/.test(rest) ? { ...names, market: "spread", side } : null;
}

/** The number in a game bet's text: "Under 41.5" → 41.5, "IND −7.5" → -7.5, "PK" → 0, "ML" → null. */
export function lineOf(text: string): number | null {
  if (/(^| )PK\b/.test(text)) return 0;
  const m = text.match(/(?:^| )([+\-−]?)(\d+(?:\.\d+)?)(?= |$)/);
  return m ? (m[1] && m[1] !== "+" ? -1 : 1) * Number(m[2]) : null;
}
