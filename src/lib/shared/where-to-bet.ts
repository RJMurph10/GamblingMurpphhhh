/**
 * Which sportsbook to place a pick at: the best price right now for the pick's side, from the prop boards
 * (props-site <league>/upcoming.json). Many books post only "220+" (an over) and no under, so a pick never
 * names a book that doesn't take its side.
 */
import type { ShopRequest } from "./best-lines";
import { propKey } from "./model-props";
import type { UpcomingPropGame } from "./prop-history.server";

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
  line: number;
  price: number;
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
    const [, , , line, over, under] = row;
    const best = g.bp?.[key];
    const [price, book] = bet.side === "over" ? [best?.[0], best?.[1]] : [best?.[2], best?.[3]];
    const own = bet.side === "over" ? over : under;
    const tag = g.bk?.[key];
    const main: Where | null =
      price != null && book
        ? { book, line, price }
        : own != null
          ? { book: tag ? bookName(tag) : "DraftKings", line, price: own }
          : null;
    if (main && main.line === bet.line) return main;
    if (bet.side === "over") {
      const rung = row[7]?.find((r) => r[0] === bet.line);
      if (rung) return { book: rung[2] ?? "DraftKings", line: rung[0], price: rung[1] };
    }
    return main ?? "none";
  }
  return null;
}

/** Now a worse number than the pick's: a lower one for an under, a higher one for an over. */
export const isWorse = (bet: PropBet, w: Where) =>
  bet.side === "over" ? w.line > bet.line : w.line < bet.line;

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
