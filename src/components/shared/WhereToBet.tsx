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
      number={w.line === bet.line ? undefined : `${side} ${w.line}`}
      price={w.price}
      note={w.line !== bet.line && isWorse(bet, w) ? "line moved, likely a pass" : undefined}
    />
  );
}

/** A side, total or moneyline's book. */
export function WhereLine({
  league,
  when,
  shop,
  line,
}: {
  league: string;
  when: string;
  shop: ShopRequest;
  /** The pick's own number, from its side. */
  line?: number | null;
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
  const ml = shop.market === "moneyline";
  const same = ml || best.line === line;
  const number =
    shop.market === "spread"
      ? best.line > 0
        ? `+${best.line}`
        : best.line < 0
          ? `−${-best.line}`
          : "PK"
      : `${shop.side === "over" ? "Over" : "Under"} ${best.line}`;
  // fewer points than the pick has, a higher total for an over, a lower one for an under
  const worse =
    !same && line != null && (shop.side === "over" ? best.line > line : best.line < line);
  return (
    <Where
      book={best.book}
      number={same ? undefined : number}
      price={best.price}
      note={worse ? "line moved" : undefined}
    />
  );
}
