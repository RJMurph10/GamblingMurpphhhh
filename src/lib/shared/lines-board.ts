import type React from "react";
import {
  bestOffers,
  mainLine,
  marketResult,
  type MarketRow,
  type PartialFlag,
} from "@/lib/nfl/more-markets";

/** The lines board's helpers (src/components/shared/LinesBoard.tsx). */

/** A team as the board shows it: its logo, name and abbreviation. */
export interface BoardTeam {
  id: string;
  abbr: string;
  name: string;
  /** The team's logo at a size (a Tailwind size class). */
  logo: (className: string) => React.ReactNode;
}

export interface BoardCtx {
  home: BoardTeam;
  away: BoardTeam;
  hq: number[];
  aq: number[];
  done: (period: string) => boolean;
  open: Map<string, MarketRow>;
  flags: Map<string, PartialFlag>;
}

export const keyOf = (r: MarketRow) => `${r[0]}|${r[1]}|${r[2]}|${r[3]}`;

/** The best offers for a market and which side won (when settled). */
export function offersOf(r: MarketRow | undefined, ctx: BoardCtx) {
  if (!r) return { offers: [] as ReturnType<typeof bestOffers>, result: null, main: null };
  const main = mainLine(r);
  return {
    offers: bestOffers(r),
    result: marketResult(r, main, ctx.hq, ctx.aq, ctx.done(r[0])),
    main,
  };
}
