/**
 * "Bet at (logo) Under 224.5 −112": the sportsbook with the best price on a pick's side right now. Shown only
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
import { bookKey, BOOK_DISPLAY } from "@/lib/shared/books";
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

function Where({ book, text, note }: { book: string; text: string; note?: string }) {
  const key = bookKey(book);
  return (
    <span
      className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-mute"
      suppressHydrationWarning
    >
      {note ? "Now at" : "Bet at"}
      <BookLogo book={book} size={18} textFallback={false} />
      <span className="text-foreground">{key ? BOOK_DISPLAY[key] : book}</span>
      <span className="font-mono font-semibold text-foreground">{text}</span>
      {note ? <span className="text-loss">{note}</span> : null}
    </span>
  );
}

/** A player prop's book. Nothing for leagues without a saved board. */
export function WhereProp({ league, when, bet }: { league: string; when: string; bet: PropBet }) {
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
  const w = on ? whereProp(q.data, bet, when) : null;
  if (!w) return null;
  const side = bet.side === "over" ? "Over" : "Under";
  if (w === "none")
    return (
      <span className="mt-1 block text-[11px] text-mute">
        No sportsbook we track has the {side.toLowerCase()} right now
      </span>
    );
  return (
    <Where
      book={w.book}
      text={`${side} ${w.line} ${odds(w.price)}`}
      note={w.line !== bet.line && isWorse(bet, w) ? "line moved, likely a pass" : undefined}
    />
  );
}

/** A side, total or moneyline's book. */
export function WhereLine({
  league,
  when,
  shop,
}: {
  league: string;
  when: string;
  shop: ShopRequest;
}) {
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
  const number =
    shop.market === "moneyline"
      ? "ML"
      : shop.market === "spread"
        ? best.line > 0
          ? `+${best.line}`
          : best.line < 0
            ? `−${-best.line}`
            : "PK"
        : `${shop.side === "over" ? "Over" : "Under"} ${best.line}`;
  return <Where book={best.book} text={`${number} ${odds(best.price)}`} />;
}
