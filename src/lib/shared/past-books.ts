/**
 * Which sportsbooks had the best price on a pick's number before its game started, for games that are over or on
 * (props-site best-lines/past-<league>.json, scripts/line-history/past-books.mjs). Pure functions.
 */
import { teamsMatch, type ShopRequest } from "./best-lines";
import type { BookedAt } from "./books";

type Side = [
  price: number | null,
  books: string[],
  otherPrice: number | null,
  otherBooks: string[],
];
export type PastGame = [
  home: string,
  away: string,
  commence: string,
  lines: {
    /** By the total: over, then under. */
    t: Record<string, Side>;
    /** By the home team's number: home, then away. */
    s: Record<string, Side>;
    m?: Side;
  },
];
export interface PastFile {
  at: string;
  games: PastGame[];
}
/** The first games every sportsbook's lines were saved for. */
export const PAST_FROM = "2026-11-06";
const NEAR = 6 * 3_600_000;

/** The games within a month ("2027-01", UTC), with the few hours either side a moved start needs. */
export function monthOf(file: PastFile | null, month: string): PastGame[] {
  const from = Date.parse(`${month}-01T00:00Z`);
  const to = Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 1);
  return (file?.games ?? []).filter(([, , at]) => {
    const t = Date.parse(at);
    return t >= from - NEAR && t < to + NEAR;
  });
}

/** The best price at the pick's number and every book that had it. `line` is from the picked side; null for a moneyline. */
export function pastBooks(
  games: PastGame[] | null | undefined,
  req: ShopRequest,
  when: string,
  line: number | null | undefined,
): BookedAt | null {
  const t = Date.parse(when);
  let best: PastGame | null = null;
  let score = 0;
  for (const g of games ?? []) {
    if (Math.abs(Date.parse(g[2]) - t) > NEAR) continue;
    const s = teamsMatch(g[0], g[1], req);
    if (s >= 0.6 && s > score) [best, score] = [g, s];
  }
  if (!best) return null;
  const { t: totals, s: spreads, m } = best[3];
  const first = req.side === "over" || req.side === "home";
  const row =
    req.market === "moneyline"
      ? m
      : line == null
        ? undefined
        : req.market === "total"
          ? totals[line]
          : // + 0 turns −0 into 0
            spreads[(first ? line : -line) + 0];
  const [price, books] = row ? (first ? [row[0], row[1]] : [row[2], row[3]]) : [null, []];
  return price == null || !books.length ? null : { books, price };
}
