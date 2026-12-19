/**
 * A team's season record against the betting lines (closing spread and total of each finished game):
 * straight up, against the spread, over/under, and its average margin against the spread.
 */
import { gameScore, type Game } from "@/data/shared/games";
import { homeLine } from "./season-pulse";

/** Betting one market every game: record and profit staking 1 unit a game at the listed price. */
export interface UnitTally {
  w: number;
  l: number;
  p: number;
  /** Profit in units (a win at +150 pays 1.5, at −150 pays 0.667; a loss costs 1). */
  u: number;
}

/** Backing the team on each market every game, and the over / under in its games. */
export interface TeamUnits {
  ml: UnitTally;
  /** Betting the opponent on the moneyline every game, at the opponent's price. */
  mlAgainst: UnitTally;
  spread: UnitTally;
  /** Betting the opponent against the spread every game. */
  spreadAgainst: UnitTally;
  over: UnitTally;
  under: UnitTally;
}

export const newTally = (): UnitTally => ({ w: 0, l: 0, p: 0, u: 0 });
export const newUnits = (): TeamUnits => ({
  ml: newTally(),
  mlAgainst: newTally(),
  spread: newTally(),
  spreadAgainst: newTally(),
  over: newTally(),
  under: newTally(),
});

/** Profit on a 1-unit win at American odds (−110 when the book's price wasn't saved). */
export const unitPayout = (price: number | null | undefined) =>
  price == null || !Number.isFinite(price) || price === 0
    ? 100 / 110
    : price < 0
      ? 100 / -price
      : price / 100;

/** Grades one bet: result > 0 won, < 0 lost, 0 push (stake back). */
export function addBet(t: UnitTally, result: number, price: number | null | undefined) {
  if (result > 0) {
    t.w++;
    t.u += unitPayout(price);
  } else if (result < 0) {
    t.l++;
    t.u -= 1;
  } else t.p++;
}

/**
 * Adds one finished game to a team's units. `line` is the team's spread (negative = favored),
 * prices are American odds (null when not saved: moneyline is skipped, spread/total use −110).
 */
export function addGameUnits(
  units: TeamUnits,
  g: {
    margin: number;
    points: number;
    ml: number | null | undefined;
    /** The opponent's moneyline (for betting against the team). */
    oppMl?: number | null;
    line: number | null;
    linePrice?: number | null;
    oppLinePrice?: number | null;
    total: number | null;
    overPrice?: number | null;
    underPrice?: number | null;
  },
) {
  const priced = (p: number | null | undefined): p is number =>
    p != null && Number.isFinite(p) && p !== 0;
  if (priced(g.ml)) addBet(units.ml, g.margin, g.ml);
  if (priced(g.oppMl)) addBet(units.mlAgainst, -g.margin, g.oppMl);
  if (g.line != null) {
    addBet(units.spread, g.margin + g.line, g.linePrice);
    addBet(units.spreadAgainst, -(g.margin + g.line), g.oppLinePrice);
  }
  if (g.total != null && g.total > 0) {
    addBet(units.over, g.points - g.total, g.overPrice);
    addBet(units.under, g.total - g.points, g.underPrice);
  }
}

export interface TeamLineRecord {
  su: { w: number; l: number; t: number };
  ats: { w: number; l: number; p: number };
  ou: { o: number; u: number; p: number };
  /** Average of (team margin + team's spread) over games with a spread; positive = beat the number. */
  avgVsSpread: number | null;
  /** Units betting the team (moneyline, spread) and the over / under every game, when priced. */
  units?: TeamUnits;
}

export function teamLineRecord(games: Game[], teamId: string): TeamLineRecord {
  const r: TeamLineRecord = {
    su: { w: 0, l: 0, t: 0 },
    ats: { w: 0, l: 0, p: 0 },
    ou: { o: 0, u: 0, p: 0 },
    avgVsSpread: null,
    units: newUnits(),
  };
  const vs: number[] = [];
  for (const g of games) {
    if (g.status !== "final" || (g.homeTeamId !== teamId && g.awayTeamId !== teamId)) continue;
    const s = gameScore(g);
    const home = g.homeTeamId === teamId;
    const margin = home ? s.home - s.away : s.away - s.home;
    if (margin > 0) r.su.w++;
    else if (margin < 0) r.su.l++;
    else r.su.t++;
    const hl = homeLine(g);
    const o = g.odds;
    addGameUnits(r.units!, {
      margin,
      points: s.home + s.away,
      ml: home ? o?.homeMoneyline : o?.awayMoneyline,
      oppMl: home ? o?.awayMoneyline : o?.homeMoneyline,
      line: hl === null ? null : home ? hl : -hl,
      linePrice: home ? o?.homeSpreadOdds : o?.awaySpreadOdds,
      oppLinePrice: home ? o?.awaySpreadOdds : o?.homeSpreadOdds,
      total: g.total > 0 ? g.total : null,
      overPrice: o?.overOdds,
      underPrice: o?.underOdds,
    });
    if (hl !== null) {
      const line = home ? hl : -hl;
      const cover = margin + line;
      vs.push(cover);
      if (cover > 0) r.ats.w++;
      else if (cover < 0) r.ats.l++;
      else r.ats.p++;
    }
    if (g.total > 0) {
      const pts = s.home + s.away;
      if (pts > g.total) r.ou.o++;
      else if (pts < g.total) r.ou.u++;
      else r.ou.p++;
    }
  }
  r.avgVsSpread = vs.length ? vs.reduce((a, b) => a + b, 0) / vs.length : null;
  return r;
}
