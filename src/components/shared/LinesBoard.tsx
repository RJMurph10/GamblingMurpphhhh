import { BookLogo } from "@/components/shared/BookLogo";
import { fmtOdds, mainLine, type MarketRow, type PartialFlag } from "@/lib/nfl/more-markets";
import { keyOf, offersOf, type BoardCtx } from "@/lib/shared/lines-board";
import { bookName } from "@/lib/shared/best-lines";

/**
 * The sportsbook board for a game's lines (the Markets tab's "All lines", every league): spread, total and
 * moneyline per team, the best price at the books' main line with that book's logo, and (once settled)
 * which side won.
 */

export function FlagBadge({ f }: { f: PartialFlag }) {
  const watch = f.tier === "watch";
  return (
    <span
      title={`Model ${Math.round(f.chance * 100)}% · ${bookName(f.book)} ${fmtOdds(f.price)}`}
      className={`ml-2 whitespace-nowrap rounded px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider ${watch ? "bg-win/15 text-win" : "bg-line/10 text-faint"}`}
    >
      {watch ? "Watch" : "Track"} {f.side} {f.line != null && f.key.includes("|ou|") ? f.line : ""}{" "}
      +{Math.round(f.ev * 100)}%
    </span>
  );
}

export type Result = boolean | null | undefined;

/** One price box, like a sportsbook button: the line on top, the price below, the book underneath. */
export function OddsCell({
  top,
  price,
  book,
  result,
}: {
  top?: string;
  price: number | null | undefined;
  book?: string;
  result?: Result;
}) {
  if (price == null)
    return (
      <div className="flex min-h-[52px] items-center justify-center rounded-lg bg-panel2/40 font-mono text-xs text-faint ring-1 ring-line/10">
        —
      </div>
    );
  return (
    <div
      className={`flex min-h-[52px] flex-col items-center justify-center rounded-lg px-1 py-1.5 text-center ring-1 ${
        result === true
          ? "bg-win/10 ring-win/40"
          : result === false
            ? "bg-panel2/30 opacity-60 ring-line/10"
            : "bg-panel2/60 ring-line/10"
      }`}
    >
      {top ? (
        <span
          className={`font-mono text-[11px] tabular-nums ${result === false ? "text-faint line-through" : "text-mute"}`}
        >
          {top}
        </span>
      ) : null}
      <span
        className={`inline-flex items-center gap-1 font-mono text-sm font-semibold tabular-nums ${
          result === true ? "text-win" : result === false ? "text-faint line-through" : "text-acc"
        }`}
      >
        {book ? <BookLogo book={book} size={14} /> : null}
        {fmtOdds(price)}
      </span>
    </div>
  );
}

/**
 * The sportsbook block for one part of the game: both teams with their logos, then spread, total and
 * moneyline side by side (away on top), best price at the books' main line.
 */
export function LinesBoard({ rows, ctx }: { rows: MarketRow[]; ctx: BoardCtx }) {
  const find = (bet: string, who: string) =>
    rows.find((r) => r[1] === bet && r[2] === who && r[3] === "points");
  const sp = offersOf(find("sp", ""), ctx);
  const tot = offersOf(find("ou", "all"), ctx);
  const ml = offersOf(find("ml", ""), ctx);
  const three = offersOf(find("ml3way", ""), ctx);
  if (!sp.offers.length && !tot.offers.length && !ml.offers.length) return null;
  const sign = (x: number | null | undefined) => (x == null ? "" : x > 0 ? `+${x}` : `${x}`);
  const teams = [
    { t: ctx.away, i: 0, ou: "O" },
    { t: ctx.home, i: 1, ou: "U" },
  ];
  const openSp = ctx.open.get(keyOf(find("sp", "") ?? ["", "", "", "", {}]));
  const openTot = ctx.open.get(keyOf(find("ou", "all") ?? ["", "", "", "", {}]));
  const openSpLine = openSp ? mainLine(openSp) : null;
  const openTotLine = openTot ? mainLine(openTot) : null;
  const flags = ["sp|", "ml|", "ou|all"]
    .map((k) => ctx.flags.get(`${rows[0]?.[0]}|${k}`))
    .filter((f): f is PartialFlag => !!f);
  return (
    <div className="px-4 py-3">
      <div className="grid grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))] items-center gap-2">
        <span />
        {["Spread", "Total", "Moneyline"].map((h) => (
          <span
            key={h}
            className="text-center font-mono text-[10px] uppercase tracking-wider text-faint"
          >
            {h}
          </span>
        ))}
        {teams.map(({ t, i, ou }) => {
          const s = sp.offers[i];
          const o = tot.offers[i];
          const m = ml.offers[i];
          return [
            <div key={`${t.id}-n`} className="flex min-w-0 items-center gap-2">
              {t.logo("size-7 shrink-0")}
              <div className="min-w-0">
                <div className="truncate font-disp text-sm font-semibold uppercase tracking-tight">
                  {t.name}
                </div>
              </div>
            </div>,
            <OddsCell
              key={`${t.id}-s`}
              top={sign(s?.line)}
              price={s?.price}
              book={s?.book}
              result={sp.result?.[i]}
            />,
            <OddsCell
              key={`${t.id}-t`}
              top={o?.line != null ? `${ou} ${o.line}` : undefined}
              price={o?.price}
              book={o?.book}
              result={tot.result?.[i]}
            />,
            <OddsCell key={`${t.id}-m`} price={m?.price} book={m?.book} result={ml.result?.[i]} />,
          ];
        })}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[10px] text-faint">
        {openSpLine != null && openSpLine !== sp.main ? (
          <span>
            Spread opened {ctx.home.logo("size-4 inline-block align-middle")} {sign(openSpLine)}
          </span>
        ) : null}
        {openTotLine != null && openTotLine !== tot.main ? (
          <span>Total opened {openTotLine}</span>
        ) : null}
        {three.offers.some(Boolean) ? (
          <span>
            3-way (tie wins): {ctx.away.logo("size-4 inline-block align-middle")}{" "}
            {three.offers[0] ? fmtOdds(three.offers[0].price) : "—"} · Tie{" "}
            {three.offers[2] ? fmtOdds(three.offers[2].price) : "—"} ·{" "}
            {ctx.home.logo("size-4 inline-block align-middle")}{" "}
            {three.offers[1] ? fmtOdds(three.offers[1].price) : "—"}
          </span>
        ) : null}
        {flags.map((f) => (
          <FlagBadge key={f.id} f={f} />
        ))}
      </div>
    </div>
  );
}
