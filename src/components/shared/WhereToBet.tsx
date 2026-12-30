/**
 * "(logo) −112": the sportsbook with the best price on a pick's side right now. Shown only
 * before the game starts, and only when a saved price says that book takes the bet.
 */
import { useQuery } from "@tanstack/react-query";
import { BookLogo } from "@/components/shared/BookLogo";
import {
  bestLineFor,
  SHOP_LEAGUES,
  type ShopLeague,
  type ShopRequest,
} from "@/lib/shared/best-lines";
import { getBestLines } from "@/lib/shared/best-lines.functions";
import { getUpcomingProps } from "@/lib/shared/prop-history.functions";
import {
  isWorse,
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
  book,
  number,
  price,
  note,
}: {
  book: string;
  number?: string;
  price: number;
  note?: string;
}) {
  return (
    <span
      className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12px]"
      suppressHydrationWarning
    >
      <BookLogo book={book} size={20} />
      <span className="font-mono font-semibold text-foreground">
        {number ? `${number} ` : ""}
        {odds(price)}
      </span>
      {note ? <span className="text-[11px] text-loss">{note}</span> : null}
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
    book: best.book,
    line: best.line,
    price: best.price,
    same: shop.market === "moneyline" || best.line === line,
  };
}

/** A price with its book's logo right before it. */
export function BookedPrice({
  book,
  price,
  size = 16,
}: {
  book?: string | null;
  price: number | null;
  size?: number;
}) {
  if (price === null) return null;
  return (
    <span
      className="inline-flex items-center gap-1 whitespace-nowrap align-middle"
      suppressHydrationWarning
    >
      {book ? <BookLogo book={book} size={size} /> : null}
      <span>{odds(price)}</span>
    </span>
  );
}

/** The price to show beside a pick: the posted one, and the book it came from where that was saved. */
interface Posted {
  price: number | null;
  book?: string | null;
  size?: number;
}

/** A prop's price: before the game the best book's at the pick's number, after that the posted one. */
export function PropPrice({ price, book, size, ...at }: PropAt & Posted) {
  const w = usePropWhere(at);
  return w && w !== "none" && w.line === at.bet.line ? (
    <BookedPrice book={w.book} price={w.price} size={size} />
  ) : (
    <BookedPrice book={book} price={price} size={size} />
  );
}

/** A side's, total's or moneyline's price, the same way. */
export function LinePrice({ price, book, size, ...at }: LineAt & Posted) {
  const w = useLineWhere(at);
  return w?.same ? (
    <BookedPrice book={w.book} price={w.price} size={size} />
  ) : (
    <BookedPrice book={book} price={price} size={size} />
  );
}

/** A row under a prop. `moved`: only when the best book's number isn't the pick's (the price has the rest). */
export function WhereProp({ moved, ...at }: PropAt & { moved?: boolean }) {
  const w = usePropWhere(at);
  const { bet } = at;
  if (!w) return null;
  const side = bet.side === "over" ? "Over" : "Under";
  if (w === "none")
    return (
      <span className="mt-1 block text-[11px] text-mute">
        No sportsbook we track has the {side.toLowerCase()} right now
      </span>
    );
  const same = w.line === bet.line;
  if (same && moved) return null;
  return (
    <Where
      book={w.book}
      number={same ? undefined : `${side} ${w.line}`}
      price={w.price}
      note={!same && isWorse(bet, w) ? "line moved, likely a pass" : undefined}
    />
  );
}

/** The same row for a side, total or moneyline. */
export function WhereLine({ moved, ...at }: LineAt & { moved?: boolean }) {
  const w = useLineWhere(at);
  const { shop, line } = at;
  if (!w || (w.same && moved)) return null;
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
      book={w.book}
      number={w.same ? undefined : number}
      price={w.price}
      note={worse ? "line moved" : undefined}
    />
  );
}
