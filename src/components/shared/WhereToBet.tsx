/**
 * "(logos) −112": every sportsbook with the best price on a pick's side right now. Shown only
 * before the game starts, and only when a saved price says that book takes the bet. A price is only ever
 * drawn beside the logo of a book that has it (owner, Jan 1, 2027), so a pick whose book we don't know has none.
 */
import { useQuery } from "@tanstack/react-query";
import { BookLogos } from "@/components/shared/BookLogo";
import { knownBooks, type BookedAt, type Books } from "@/lib/shared/books";
import {
  bestLineFor,
  SHOP_LEAGUES,
  type ShopLeague,
  type ShopRequest,
} from "@/lib/shared/best-lines";
import { getBestLines } from "@/lib/shared/best-lines.functions";
import { PAST_FROM, pastBooks } from "@/lib/shared/past-books";
import { getPastBooks } from "@/lib/shared/past-books.functions";
import { getUpcomingProps } from "@/lib/shared/prop-history.functions";
import {
  isWorse,
  pastLimit,
  PROP_LEAGUES,
  whereProp,
  type PropBet,
  type PropBoardLeague,
} from "@/lib/shared/where-to-bet";

const odds = (p: number) => (p > 0 ? `+${p}` : `−${-p}`);
const LINES_FRESH = 6 * 3_600_000;
const ahead = (when: string) => Date.parse(when) > Date.now();

/** The logo and price; the number too when it isn't the pick's own. */
function Where({
  books,
  number,
  price,
  note,
  good,
}: {
  books: string[];
  number?: string;
  price: number;
  note?: string;
  good?: string;
}) {
  return (
    <span
      className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12px]"
      suppressHydrationWarning
    >
      <BookLogos books={books} size={20} />
      <span className="font-mono font-semibold text-foreground">
        {number ? `${number} ` : ""}
        {odds(price)}
      </span>
      {note ? <span className="text-[11px] text-loss">{note}</span> : null}
      {good ? <span className="text-[11px] text-win">{good}</span> : null}
    </span>
  );
}

interface PropAt {
  league: string;
  when: string;
  bet: PropBet;
}
function usePropWhere({ league, when, bet }: PropAt) {
  const board = (PROP_LEAGUES as readonly string[]).includes(league)
    ? (league as PropBoardLeague)
    : null;
  const on = Boolean(board) && ahead(when);
  const q = useQuery({
    queryKey: ["upcoming-props", board],
    queryFn: () => getUpcomingProps({ data: { league: board! } }),
    enabled: on,
    staleTime: 5 * 60_000,
    retry: 1,
  });
  return on ? whereProp(q.data, bet, when) : null;
}

interface LineAt {
  league: string;
  when: string;
  shop: ShopRequest;
  /** The pick's own number, from its side. */
  line?: number | null;
}
function useLineWhere({ league, when, shop, line }: LineAt) {
  const board = (SHOP_LEAGUES as readonly string[]).includes(league)
    ? (league as ShopLeague)
    : null;
  const on = Boolean(board) && ahead(when);
  const q = useQuery({
    queryKey: ["best-lines", board],
    queryFn: () => getBestLines({ data: { league: board! } }),
    enabled: on,
    staleTime: 10 * 60_000,
    retry: 1,
  });
  const best = on ? bestLineFor(q.data, shop, when) : null;
  if (!best?.at || best.price === null || Date.now() - Date.parse(best.at) > LINES_FRESH)
    return null;
  return {
    books: best.tied,
    line: best.line,
    price: best.price,
    same: shop.market === "moneyline" || best.line === line,
  };
}

/**
 * A price with the logos of every book that has it right before it. Nothing when we don't know the book; only the
 * logos when the book is known but not what it charged.
 */
export function BookedPrice({
  books,
  price,
  size = 16,
}: {
  books: Books;
  price: number | null;
  size?: number;
}) {
  if (!knownBooks(books).length) return null;
  return (
    <span
      className="inline-flex items-center gap-1 whitespace-nowrap align-middle"
      suppressHydrationWarning
    >
      <BookLogos books={books} size={size} />
      {price === null ? null : <span>{odds(price)}</span>}
    </span>
  );
}

/** What to show beside a pick when there's no live price at its number: the one it was posted at, and that book. */
interface Posted {
  price: number | null;
  books: Books;
  size?: number;
}

/** A prop's price: before the game the best books' at the pick's number, after that the posted one. */
export function PropPrice({ price, books, size, ...at }: PropAt & Posted) {
  const w = usePropWhere(at);
  return w && w !== "none" && w.line === at.bet.line ? (
    <BookedPrice books={w.books} price={w.price} size={size} />
  ) : (
    <BookedPrice books={books} price={price} size={size} />
  );
}

/** Once a game has started: the best price at the pick's number before it did, with every book that had it. */
function usePastBooks({ league, when, shop, line }: LineAt): BookedAt | null {
  const board = (SHOP_LEAGUES as readonly string[]).includes(league)
    ? (league as ShopLeague)
    : null;
  const t = Date.parse(when);
  const on = Boolean(board) && !ahead(when) && t >= Date.parse(PAST_FROM);
  const month = on ? new Date(t).toISOString().slice(0, 7) : "";
  const q = useQuery({
    queryKey: ["past-books", board, month],
    queryFn: () => getPastBooks({ data: { league: board!, month } }),
    enabled: on,
    staleTime: 30 * 60_000,
    retry: 1,
  });
  return on ? pastBooks(q.data, shop, when, line) : null;
}

/** A side's, total's or moneyline's price: the best books' now, or the best ones' before the game once it's on. */
export function LinePrice({ price, books, size, ...at }: LineAt & Posted) {
  const w = useLineWhere(at);
  const past = usePastBooks(at);
  if (past) return <BookedPrice {...past} size={size} />;
  return w?.same ? (
    <BookedPrice books={w.books} price={w.price} size={size} />
  ) : (
    <BookedPrice books={books} price={price} size={size} />
  );
}

interface RowOpts {
  /** The worst price to take, when the pick has one (limitOf). */
  limit?: number | null;
  moved?: boolean;
  /** Shown when no live price is saved, and once the game has started. */
  posted?: BookedAt;
}
/** The posted price on its own row. */
export const PostedRow = ({ at }: { at?: BookedAt }) =>
  at && knownBooks(at.books).length ? (
    <span className="mt-1 block font-mono text-[12px] font-semibold text-foreground">
      <BookedPrice books={at.books} price={at.price} size={20} />
    </span>
  ) : null;

/** A row under a prop. `moved`: only when the best book's number isn't the pick's (the price has the rest). */
export function WhereProp({ moved, posted, limit, ...at }: PropAt & RowOpts) {
  const w = usePropWhere(at);
  const { bet } = at;
  if (!w) return <PostedRow at={posted} />;
  const side = bet.side === "over" ? "Over" : "Under";
  if (w === "none")
    return (
      <span className="mt-1 block text-[11px] text-mute">
        No sportsbook we track has the {side.toLowerCase()} right now
      </span>
    );
  const same = w.line === bet.line;
  // the price on the pick's own number has gone past what it's worth
  const past =
    same && pastLimit(w.price, limit) ? `past our ${odds(limit!)} limit, pass` : undefined;
  const better = w.better ? (
    <Where
      books={w.better.books}
      number={`${side} ${w.better.line}`}
      price={w.better.price}
      good="better number"
    />
  ) : null;
  if (same && moved)
    return (
      <>
        {past ? (
          <span className="mt-1 block text-[11px] text-loss" suppressHydrationWarning>
            {past}
          </span>
        ) : null}
        {better}
      </>
    );
  return (
    <>
      <Where
        books={w.books}
        number={same ? undefined : `${side} ${w.line}`}
        price={w.price}
        note={!same && isWorse(bet, w) ? "line moved, likely a pass" : past}
      />
      {better}
    </>
  );
}

/** The same row for a side, total or moneyline. */
export function WhereLine({ moved, posted, ...at }: LineAt & RowOpts) {
  const w = useLineWhere(at);
  const past = usePastBooks(at);
  const { shop, line } = at;
  if (!w) return <PostedRow at={moved ? posted : (past ?? posted)} />;
  if (w.same && moved) return null;
  const number =
    shop.market === "spread"
      ? w.line > 0
        ? `+${w.line}`
        : w.line < 0
          ? `−${-w.line}`
          : "PK"
      : `${shop.side === "over" ? "Over" : "Under"} ${w.line}`;
  // fewer points than the pick has, a higher total for an over, a lower one for an under
  const worse = !w.same && line != null && (shop.side === "over" ? w.line > line : w.line < line);
  return (
    <Where
      books={w.books}
      number={w.same ? undefined : number}
      price={w.price}
      note={worse ? "line moved" : undefined}
    />
  );
}
