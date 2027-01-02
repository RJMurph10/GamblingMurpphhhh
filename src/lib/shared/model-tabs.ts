/**
 * The model pages' Lines tab, the same for every sport: each league turns its own model rows into LinePicks here,
 * and src/components/shared/ModelTabs.tsx draws them (six boxes, then moneyline, spread and total).
 */
import { teamById } from "@/data/shared/teams";
import { gameScore, type Game } from "@/data/shared/games";
import { isStrongWind } from "@/lib/nfl/wind-stars";
import { bookKey, type BookedAt } from "./books";
import type { GameModelRow, ModelPick } from "./game-model";
import { mlbSpotRule, nhlTagStars, restStars } from "./game-bets";
import type { LivePick } from "./live-results";
import { homeLine } from "./season-pulse";
import {
  returnOf,
  starsOf,
  TIER_RULES,
  type StarCount,
  type TierRule,
  type TierRuleId,
} from "./star-tiers";

export type LineMarket = "moneyline" | "spread" | "total";
export type Result = "win" | "loss" | "push";

export interface GameRef {
  id: string;
  when: string;
  away: string;
  home: string;
  status: "scheduled" | "live" | "final";
  /** Away, home. */
  score?: [number, number] | null;
  /** Full names, to find the game in the sportsbooks' files. */
  names?: { away: string; home: string };
  /** The line the site has for the game now, and the book it's from. */
  odds?: GameQuote | null;
}

/** A game's posted line with its prices. `spread` is the home team's. */
export interface GameQuote {
  provider?: string;
  spread?: number | null;
  total?: number | null;
  mlHome?: number | null;
  mlAway?: number | null;
  spreadOddsHome?: number | null;
  spreadOddsAway?: number | null;
  overOdds?: number | null;
  underOdds?: number | null;
  /** The same book's opening line, for a pick still at that number. */
  open?: Omit<GameQuote, "open" | "provider"> | null;
}
/** A basketball game's line and its opener together. */
export const hoopsQuote = (g: {
  odds?: GameQuote | null;
  open?: GameQuote["open"];
}): GameQuote | null => (g.odds || g.open ? { ...g.odds, open: g.open ?? g.odds?.open } : null);

/** ESPN's feed has been DraftKings since the 2026 seasons; older games came from several books and don't say which. */
const DRAFTKINGS_FROM = "2026-04";

/** A line's price on a pick's side, while it's at the pick's number. */
function sidePrice(
  o: Omit<GameQuote, "open"> | null | undefined,
  p: { market: LineMarket; side: string; line: number | null },
): number | null | undefined {
  if (!o) return null;
  const home = p.side === "home";
  if (p.market === "moneyline") return home ? o.mlHome : o.mlAway;
  if (p.market === "total") {
    if (p.line !== o.total) return null;
    return p.side === "over" ? o.overOdds : p.side === "under" ? o.underOdds : null;
  }
  if (o.spread == null || p.line !== (home ? o.spread : -o.spread)) return null;
  return home ? o.spreadOddsHome : o.spreadOddsAway;
}

/** The book a pick's number is from, with its price for that side while it still has the same number. */
export function quoteOf(
  odds: GameQuote | null | undefined,
  when: string,
  p: { market: LineMarket; side: string; line: number | null; price?: number | null },
): BookedAt | undefined {
  const named = bookKey(odds?.provider) ? odds!.provider! : undefined;
  const book = named ?? (when >= DRAFTKINGS_FROM ? "DraftKings" : undefined);
  if (!book) return undefined;
  const price = p.price ?? sidePrice(odds, p) ?? sidePrice(odds?.open, p) ?? null;
  return { books: [book], price };
}

export interface LinePick {
  key: string;
  game: GameRef;
  market: LineMarket;
  side: "home" | "away" | "over" | "under";
  /** From the picked side's view; null for a moneyline. */
  line: number | null;
  /** American odds; null = no price saved (spreads and totals then count at -110). */
  price: number | null;
  /** `price` is the usual -110, not one a book posted: it grades the pick and is never shown. */
  assumed?: boolean;
  /** The model's reason: "62%", "3.1 pts off". */
  model?: string;
  stars: StarCount;
  /** Followed but not proven. */
  tracked?: boolean;
  /** Its rule, when it has one (star-tiers.ts id). */
  rule?: string;
  /** A rule without a star-tiers entry, in words. */
  ruleName?: string;
  /** Part of the model's call on every game (the ★ boxes and rules count the rest). */
  every: boolean;
  result: Result | null;
  /** 0 when the result is known but there was no moneyline price. */
  units: number;
  /** False when the result earned no units because there was no price. */
  priced: boolean;
  /** Points the line moved toward the pick since it opened. */
  clv?: number | null;
  backtest?: boolean;
}

/** The book and price to show beside a pick; undefined when we don't know whose number it was. */
export const bookedAt = (p: LinePick): BookedAt | undefined =>
  quoteOf(p.game.odds, p.game.when, { ...p, price: p.assumed ? null : p.price });

export const payout = (price: number) => (price > 0 ? price / 100 : 100 / -price);
const unitsAt = (r: Result | null, price: number) =>
  r === "win" ? payout(price) : r === "loss" ? -1 : 0;

export interface Tally {
  w: number;
  l: number;
  p: number;
  u: number;
  /** Bets the units are on. */
  n: number;
}
export function tally(
  picks: { result: string | null | undefined; units: number; priced?: boolean }[],
): Tally {
  const t: Tally = { w: 0, l: 0, p: 0, u: 0, n: 0 };
  for (const x of picks) {
    if (x.result === "win") t.w += 1;
    else if (x.result === "loss") t.l += 1;
    else if (x.result === "push") t.p += 1;
    else continue;
    if (x.priced !== false) {
      t.u += x.units;
      t.n += 1;
    }
  }
  t.u = Math.round(t.u * 100) / 100;
  return t;
}
export const recordText = (t: Tally) =>
  t.w + t.l + t.p ? `${t.w}-${t.l}${t.p ? `-${t.p}` : ""}` : "—";
export const winShare = (t: Tally) => (t.w + t.l ? (100 * t.w) / (t.w + t.l) : null);
export const unitsText = (u: number, digits = 1) =>
  `${u > 0 ? "+" : u < 0 ? "−" : ""}${Math.abs(u).toFixed(digits)}u`;

/** ★ picks that count: worked out before the game, not a backtest. */
export const isBest = (p: LinePick) => p.stars > 0 && !p.backtest;
/** The season's ★ picks, or its ★ backtests when the rules went live after its last game. */
export function bestPicks(picks: LinePick[]): { list: LinePick[]; backtest: boolean } {
  const live = picks.filter(isBest);
  const back = picks.filter((p) => p.stars > 0 && p.backtest);
  return live.some((p) => p.result) || !back.length
    ? { list: live, backtest: false }
    : { list: back, backtest: true };
}
/** The day a sport's ★ rules went on the site, where that was after a season it already played. */
const RULES_FROM = { wnba: "2026-11-05", mlb: "2026-11-10", lacrosse: "2026-12-19" };

export interface Box {
  label: string;
  value: string;
  note: string;
  tone: "win" | "loss" | "mute";
}
export const MARKET_NAMES: Record<LineMarket, string> = {
  moneyline: "Moneyline",
  spread: "Spread",
  total: "Total",
};

/** The six boxes on top of every model page. */
export function modelBoxes(picks: LinePick[], spreadName = "Against the spread"): Box[] {
  const every = picks.filter((p) => p.every);
  const tone = (t: Tally) => (t.u > 0 ? "win" : t.u < 0 ? "loss" : "mute");
  const of = (label: string, list: LinePick[]): Box => {
    const t = tally(list);
    const s = winShare(t);
    const long = t.p > 0 && recordText(t).length > 9;
    return {
      label,
      // a long record's pushes go in the note, so it fits a phone's box
      value: long ? `${t.w}-${t.l}` : recordText(t),
      note:
        s === null
          ? "Nothing graded yet"
          : `${s.toFixed(1)}%${long ? ` · ${t.p} pushes` : ""}${t.n ? ` · ${unitsText(t.u, 2)}` : " · no prices"}`,
      tone: tone(t),
    };
  };
  const all = tally(every);
  const { list: best, backtest } = bestPicks(picks);
  // the ★ picks' line moves; a sport without them falls back to every pick
  const withMove = (list: LinePick[]) => list.filter((p) => p.result && p.clv != null);
  const starred = withMove(best);
  const moved = starred.length ? starred : withMove(picks);
  const up = moved.filter((p) => p.clv! > 0).length;
  const down = moved.filter((p) => p.clv! < 0).length;
  const roi = all.n ? (100 * all.u) / all.n : null;
  return [
    {
      label: "Units · every game",
      value: all.n ? unitsText(all.u, 2) : "—",
      note: roi === null ? "Nothing graded yet" : `ROI ${roi > 0 ? "+" : ""}${roi.toFixed(1)}%`,
      tone: tone(all),
    },
    of(
      "Winner · every game",
      every.filter((p) => p.market === "moneyline"),
    ),
    of(
      spreadName,
      every.filter((p) => p.market === "spread"),
    ),
    of(
      "Over / under",
      every.filter((p) => p.market === "total"),
    ),
    of(backtest ? "★ Best bets · backtest" : "★ Best bets", best),
    {
      label: starred.length ? "★ Line moved our way" : "Line moved our way",
      value: up + down ? `${Math.round((100 * up) / moved.length)}%` : "—",
      note:
        moved.length && !(up + down)
          ? `${moved.length} picks · no moves saved yet`
          : moved.length
            ? `${moved.length} picks · against ${Math.round((100 * down) / moved.length)}%`
            : "Needs games with an opening line",
      tone: up === down ? "mute" : up > down ? "win" : "loss",
    },
  ];
}

export interface Shared {
  name: string;
  t: Tally;
}
/** What a market's every-game picks have in common: favorites, underdogs, home, road, overs, unders. */
export function inCommon(picks: LinePick[], market: LineMarket): Shared[] {
  const mine = picks.filter((p) => p.market === market && p.every && p.result);
  const favorite = (p: LinePick) => {
    const n = market === "moneyline" ? p.price : p.line;
    return n === null || n === 0 ? null : n < 0;
  };
  const kinds: [string, (p: LinePick) => boolean][] =
    market === "total"
      ? [
          ["Overs", (p) => p.side === "over"],
          ["Unders", (p) => p.side === "under"],
        ]
      : [
          ["Favorites", (p) => favorite(p) === true],
          ["Underdogs", (p) => favorite(p) === false],
          ["Home teams", (p) => p.side === "home"],
          ["Road teams", (p) => p.side === "away"],
        ];
  return kinds
    .map(([name, test]) => ({ name, t: tally(mine.filter(test)) }))
    .filter((x) => x.t.w + x.t.l > 0);
}

export interface RuleRow {
  id: string;
  name: string;
  stars: StarCount;
  /** This season, worked out or posted before the games. */
  live: Tally;
  /** This season's backtest. */
  back: Tally;
  /** Past seasons, from the rule's record on the stars page. */
  past?: { won: number; lost: number; roi: number };
}
type RulePick = {
  rule?: string;
  ruleName?: string;
  stars: StarCount;
  result: string | null;
  units: number;
  priced?: boolean;
  backtest?: boolean;
};
/** One row a rule, strongest first. */
export function ruleRows(picks: RulePick[]): RuleRow[] {
  const by = new Map<string, RulePick[]>();
  for (const p of picks) {
    const id = p.rule ?? p.ruleName;
    if (id) by.set(id, [...(by.get(id) ?? []), p]);
  }
  return [...by]
    .map(([id, list]) => {
      const r = (TIER_RULES as Record<string, TierRule>)[id];
      return {
        id,
        name: r?.name ?? list[0].ruleName ?? id,
        stars: list.reduce<StarCount>((m, p) => (p.stars > m ? p.stars : m), 0),
        live: tally(list.filter((p) => !p.backtest)),
        back: tally(list.filter((p) => p.backtest)),
        past: r ? { won: r.won, lost: r.lost, roi: 100 * returnOf(r) } : undefined,
      };
    })
    .sort((a, b) => b.stars - a.stars || (b.past?.roi ?? -99) - (a.past?.roi ?? -99));
}

/**
 * One pick a game in a market, for the lists: the bet if there is one (more stars first, then a tracked pick),
 * else the model's lean. The lean can be the other side, and showing both reads like betting both teams.
 */
export function onePickAGame(picks: LinePick[]): LinePick[] {
  const by = new Map<string, LinePick>();
  const rank = (p: LinePick) => p.stars * 4 + (p.tracked ? 2 : 0) + (p.backtest ? 0 : 1);
  for (const p of picks) {
    // one team's total is its own bet beside the game's
    const team = p.market === "total" && (p.side === "home" || p.side === "away") ? p.side : "";
    const key = `${p.game.id}|${p.market}|${team}`;
    const had = by.get(key);
    if (!had || rank(p) > rank(had)) by.set(key, p);
  }
  return [...by.values()];
}

/** Upcoming picks (★ first, then by start) and graded ones (newest first). */
export function splitPicks<T extends { stars: number; result: string | null; tracked?: boolean }>(
  picks: T[],
  at: (p: T) => string,
  days: number,
  now = Date.now(),
): { next: T[]; done: T[] } {
  const next = picks
    .filter((p) => {
      const t = Date.parse(at(p));
      return !p.result && t > now - 5 * 3_600_000 && t < now + days * 86_400_000;
    })
    .sort(
      (a, b) =>
        b.stars - a.stars ||
        Number(!!b.tracked) - Number(!!a.tracked) ||
        at(a).localeCompare(at(b)),
    );
  const done = picks
    .filter((p) => p.result)
    .sort((a, b) => at(b).localeCompare(at(a)) || b.stars - a.stars);
  return { next, done };
}

/* ---------- football ---------- */

/** A football ★ pick's rule in star-tiers.ts. */
export function footballRule(p: ModelPick, g: Game): TierRuleId | undefined {
  if (p.reason === "wind" && isStrongWind(p.wind, g.kickoffIso)) return "nfl-wind-strong";
  const league = g.homeTeamId.startsWith("cfb-") ? "cfb" : "nfl";
  const id = `${league}-${p.reason}`;
  return id in TIER_RULES ? (id as TierRuleId) : undefined;
}

export const footballQuote = (g: Game): GameQuote => ({
  spread: homeLine(g),
  total: g.total > 0 ? g.total : null,
  mlHome: g.odds?.homeMoneyline,
  mlAway: g.odds?.awayMoneyline,
  spreadOddsHome: g.odds?.homeSpreadOdds,
  spreadOddsAway: g.odds?.awaySpreadOdds,
  overOdds: g.odds?.overOdds,
  underOdds: g.odds?.underOdds,
  open: {
    spread: g.odds?.homeSpreadOpen,
    total: g.odds?.totalOpen,
    spreadOddsHome: g.odds?.homeSpreadOpenOdds,
    spreadOddsAway: g.odds?.awaySpreadOpenOdds,
    overOdds: g.odds?.overOpenOdds,
    underOdds: g.odds?.underOpenOdds,
  },
});

export function footballRef(g: Game): GameRef {
  const s = g.status === "scheduled" ? null : gameScore(g);
  const score = s ? ([Number(s.away), Number(s.home)] as [number, number]) : null;
  const away = teamById(g.awayTeamId);
  const home = teamById(g.homeTeamId);
  return {
    id: g.id,
    when: g.kickoffIso ?? "",
    away: away?.abbr ?? "",
    home: home?.abbr ?? "",
    status: g.status === "final" ? "final" : g.status === "live" ? "live" : "scheduled",
    score: score && score.every(Number.isFinite) ? score : null,
    ...(away && home
      ? { names: { away: `${away.city} ${away.name}`, home: `${home.city} ${home.name}` } }
      : {}),
    odds: footballQuote(g),
  };
}

export function footballLines(rows: GameModelRow[]): LinePick[] {
  return rows.flatMap((r) => {
    const game = footballRef(r.game);
    const used = new Set<ModelPick>();
    const one = (p: ModelPick, best: ModelPick | undefined, every: boolean): LinePick => {
      const rule = best ? footballRule(best, r.game) : undefined;
      return {
        key: `${game.id}-${p.market}-${every ? "e" : "b"}`,
        game,
        market: p.market === "team-total" ? "total" : p.market,
        side: p.side,
        line: p.line ?? null,
        price: p.odds ?? null,
        assumed: p.market !== "moneyline",
        model:
          p.market === "moneyline"
            ? p.modelProb !== undefined
              ? `${Math.round(100 * p.modelProb)}% to win`
              : undefined
            : p.edge
              ? `${p.edge.toFixed(1)} pts off the line`
              : undefined,
        stars: best ? (rule ? starsOf(rule) : 1) : 0,
        rule,
        ruleName: best && !rule ? best.reason : undefined,
        every,
        result: p.result === "pending" ? null : p.result,
        units: p.units,
        priced: p.market !== "moneyline" || p.odds !== undefined,
        clv: p.clv,
      };
    };
    const calls = r.predictions.map((p) => {
      const best = r.picks.find(
        (b) => b.best && b.market === p.market && b.side === p.side && b.line === p.line,
      );
      if (best) used.add(best);
      return one(p, best, true);
    });
    // a ★ at another number (the opener) than the every-game call is its own bet
    return [
      ...calls,
      ...r.picks.filter((b) => b.best && !used.has(b)).map((b) => one(b, b, false)),
    ];
  });
}

/* ---------- NBA, WNBA and college basketball: the same row shape ---------- */

interface HoopsSide {
  team: { abbr: string; name?: string };
  score: number | null;
}
interface HoopsGame {
  id: string;
  date: string;
  status: string;
  away: HoopsSide;
  home: HoopsSide;
  odds?: GameQuote | null;
  open?: GameQuote["open"];
  nonDivisionI?: boolean;
}
export interface HoopsRow {
  game: HoopsGame;
  moneyline: {
    pick: "home" | "away";
    prob: number;
    result: Result | null;
    units: number | null;
  };
  spread: {
    pick: "home" | "away";
    line: number;
    edge: number;
    result: Result | null;
    clv?: number | null;
    stars?: StarCount;
  } | null;
  total: {
    pick: "over" | "under";
    line: number;
    edge: number;
    best?: boolean;
    result: Result | null;
    clv?: number | null;
  } | null;
  best?: {
    pick: "over" | "under";
    line: number;
    edge: number;
    result: Result | null;
    rule: string;
    stars?: StarCount;
    clv?: number | null;
  } | null;
  short?: {
    pick: "home" | "away";
    line: number;
    minutes: number;
    result: Result | null;
    stars: StarCount;
  } | null;
  shortMl?: {
    pick: "home" | "away";
    price: number;
    result: Result | null;
    units: number | null;
    stars: StarCount;
    backtest: boolean;
  } | null;
}
export type HoopsLeague = "nba" | "wnba" | "cbb" | "wcbb";

export function hoopsRef(g: {
  id: string;
  date: string;
  status: string;
  away: HoopsSide;
  home: HoopsSide;
  odds?: GameQuote | null;
  open?: GameQuote["open"];
}): GameRef {
  return {
    id: g.id,
    when: g.date,
    away: g.away.team.abbr,
    home: g.home.team.abbr,
    status: g.status === "final" ? "final" : g.status === "live" ? "live" : "scheduled",
    score:
      g.away.score !== null && g.home.score !== null && g.status !== "scheduled"
        ? [g.away.score, g.home.score]
        : null,
    ...(g.away.team.name && g.home.team.name
      ? { names: { away: g.away.team.name, home: g.home.team.name } }
      : {}),
    odds: hoopsQuote(g),
  };
}

function hoopsTotalRule(league: HoopsLeague, b: NonNullable<HoopsRow["best"]>) {
  if (league === "wnba") return { rule: "wnba-total" };
  if (league === "wcbb")
    return {
      rule:
        b.rule !== "tourney"
          ? "wcbb-total"
          : b.stars === 3
            ? "wcbb-tourney-strong"
            : "wcbb-tourney",
    };
  return b.rule === "edge" ? { rule: "cbb-total-strong" } : { ruleName: "MAAC conference unders" };
}

/** Men's college: once the line is this far past our number, totals and spreads both lost from there (research/roi/every_rule.md). */
export const CBB_PASS_MOVE = 2;
const passNote = (league: HoopsLeague, status: string | undefined, clv?: number | null) =>
  league === "cbb" && status === "scheduled" && clv != null && clv >= CBB_PASS_MOVE
    ? ` · line moved ${clv}, pass`
    : "";

export function hoopsLines(rows: HoopsRow[], league: HoopsLeague): LinePick[] {
  const college = league === "cbb" || league === "wcbb";
  return rows.flatMap((r) => {
    // like the college dashboards: no games against schools outside Division I
    if (r.game.nonDivisionI) return [];
    const game = hoopsRef(r.game);
    const early = league === "wnba" && game.when < RULES_FROM.wnba;
    const out: LinePick[] = [];
    const add = (
      p: Partial<LinePick> & Pick<LinePick, "market" | "side" | "line" | "result" | "every">,
      tag = "",
    ) =>
      out.push({
        key: `${game.id}-${p.market}${tag}`,
        game,
        price: null,
        stars: 0,
        units: unitsAt(p.result, p.price ?? -110),
        priced: true,
        ...p,
      });
    const m = r.moneyline;
    const price = (m.pick === "home" ? r.game.odds?.mlHome : r.game.odds?.mlAway) ?? null;
    // many college games never get a moneyline; their dashboards count winners only where there was one
    if (!college || !m.result || m.units !== null)
      add({
        market: "moneyline",
        side: m.pick,
        line: null,
        price,
        model: m.prob > 0.99 ? "99%+ to win" : `${Math.round(100 * m.prob)}% to win`,
        result: m.result,
        units: m.units ?? 0,
        priced: m.units !== null,
        every: true,
      });
    if (r.spread) {
      const s = r.spread;
      const stars = s.stars ?? 0;
      add({
        market: "spread",
        side: s.pick,
        line: s.pick === "home" ? s.line : -s.line,
        model: `${s.edge.toFixed(1)} pts off the line${stars ? passNote(league, game.status, s.clv) : ""}`,
        result: s.result,
        stars,
        rule: stars ? (stars === 3 ? "cbb-spread-strong" : "cbb-spread") : undefined,
        clv: s.clv,
        every: true,
      });
    }
    const b = r.best;
    const t = r.total;
    const same = !!(b && t && b.pick === t.pick && b.line === t.line);
    if (t) {
      const nba = league === "nba" && t.best;
      add({
        market: "total",
        side: t.pick,
        line: t.line,
        model: `${t.edge.toFixed(1)} pts off the line${same ? passNote(league, game.status, t.clv) : ""}`,
        result: t.result,
        stars: nba ? starsOf("nba-total") : same ? (b!.stars ?? starsOf("wnba-total")) : 0,
        backtest: same && early,
        ...(nba ? { rule: "nba-total" } : same ? hoopsTotalRule(league, b!) : {}),
        clv: t.clv,
        every: true,
      });
    }
    if (b && !same)
      add(
        {
          market: "total",
          side: b.pick,
          line: b.line,
          model: b.edge
            ? `${b.edge.toFixed(1)} pts off the line${passNote(league, game.status, b.clv)}`
            : undefined,
          result: b.result,
          stars: b.stars ?? starsOf("wnba-total"),
          ...hoopsTotalRule(league, b),
          backtest: early,
          clv: b.clv,
          every: false,
        },
        "-b",
      );
    if (r.short) {
      const s = r.short;
      add(
        {
          market: "spread",
          side: s.pick,
          line: s.pick === "home" ? s.line : -s.line,
          model: `opponent missing ${s.minutes} more minutes`,
          result: s.result,
          stars: s.stars,
          rule: s.stars === 3 ? "wcbb-short-strong" : "wcbb-short",
          every: false,
        },
        "-s",
      );
    }
    if (r.shortMl) {
      const s = r.shortMl;
      add(
        {
          market: "moneyline",
          side: s.pick,
          line: null,
          price: s.price,
          model: "opponent short-handed",
          result: s.result,
          units: s.units ?? 0,
          stars: s.stars,
          rule: "wcbb-short-ml",
          backtest: s.backtest,
          every: false,
        },
        "-s",
      );
    }
    return out;
  });
}

/* ---------- NHL ---------- */

interface NhlPickLike {
  market: "moneyline" | "puckLine" | "total";
  label: string;
  side: "home" | "away" | "over" | "under";
  odds: number | null;
  prob: number;
  edge: number | null;
  result: string;
  units: number;
}
export interface NhlRowLike {
  game: HoopsGame;
  picks: NhlPickLike[];
  trackedPick: NhlPickLike | null;
  trackedMove: number | null;
}
const NHL_EDGE = "Model 6+ points over the opening price";
export function nhlLines(rows: NhlRowLike[], log: LivePick[]): LinePick[] {
  const stars = restStars(log);
  const shot = { both: nhlTagStars(log, "both"), "shots-total": nhlTagStars(log, "shots-total") };
  const shotLog = new Map<string, LivePick[]>();
  for (const p of log)
    if (p.tag === "both" || p.tag === "shots-total")
      shotLog.set(p.id.split("-")[0], [...(shotLog.get(p.id.split("-")[0]) ?? []), p]);
  // ESPN drops a finished game's opening price, so the pick saved before the game fills in
  const saved = new Map(
    log
      .filter((p) => p.tag === "star" && p.market === "moneyline")
      .map((p) => [p.id.split("-")[0], p]),
  );
  const rested = new Map(log.filter((p) => p.tag === "rested").map((p) => [p.id.split("-")[0], p]));
  return rows.flatMap((r) => {
    const game = hoopsRef(r.game);
    const one = (p: NhlPickLike, tracked: boolean): LinePick => ({
      key: `${game.id}-${p.market}${tracked ? "-t" : ""}`,
      game,
      market: p.market === "puckLine" ? "spread" : p.market,
      side: p.side,
      line: p.market === "moneyline" ? null : Number(/[-+]?\d+(\.\d+)?$/.exec(p.label)?.[0] ?? NaN),
      price: p.odds,
      model: tracked
        ? `${(100 * (p.edge ?? 0)).toFixed(0)} pts over the opening price`
        : `${Math.round(100 * p.prob)}%`,
      stars: 0,
      tracked,
      ruleName: tracked ? NHL_EDGE : undefined,
      every: !tracked,
      result: p.result === "pending" ? null : (p.result as Result),
      units: p.units,
      priced: p.odds !== null,
      clv: tracked ? r.trackedMove : undefined,
    });
    const out = r.picks.map((p) => one(p, false));
    const logged = saved.get(game.id);
    if (r.trackedPick) out.push(one(r.trackedPick, true));
    else if (logged)
      out.push({
        key: `${game.id}-moneyline-t`,
        game,
        market: "moneyline",
        side: logged.pick.split(" ")[0] === game.home ? "home" : "away",
        line: null,
        price: logged.price ?? null,
        stars: 0,
        tracked: true,
        ruleName: NHL_EDGE,
        every: false,
        result: logged.result,
        units: logged.units ?? 0,
        priced: true,
        clv: logged.clv,
      });
    const rest = rested.get(game.id);
    if (rest)
      out.push({
        key: `${game.id}-rested`,
        game,
        market: "moneyline",
        side: rest.pick.split(" ")[0] === game.home ? "home" : "away",
        line: null,
        price: rest.price ?? null,
        model: "opponent played last night",
        stars,
        tracked: !stars,
        rule: "nhl-rest",
        every: false,
        result: rest.result,
        units: rest.units ?? 0,
        priced: true,
        clv: rest.clv,
      });
    for (const p of shotLog.get(game.id) ?? []) {
      const total = p.tag === "shots-total";
      const n = shot[p.tag as "both" | "shots-total"];
      out.push({
        key: `${game.id}-${p.tag}`,
        game,
        market: total ? "total" : "moneyline",
        side: total
          ? p.pick.startsWith("Over")
            ? "over"
            : "under"
          : p.pick.split(" ")[0] === game.home
            ? "home"
            : "away",
        line: total ? p.line : null,
        price: p.price ?? null,
        model: total
          ? `${p.model?.toFixed(1)} goals`
          : `both models ${(100 * (p.edge ?? 0)).toFixed(0)}+ pts over the price`,
        stars: n,
        tracked: !n,
        rule: total ? "nhl-total" : "nhl-both",
        every: false,
        result: p.result,
        units: p.units ?? 0,
        priced: true,
        clv: p.clv,
      });
    }
    return out;
  });
}

/* ---------- lacrosse (college and PLL): saved picks beside each game ---------- */

export interface LaxGameLike {
  ref: GameRef;
  mlHome: number | null;
  mlAway: number | null;
  spread: number | null;
  total: number | null;
  /** [margin, winner, result, spread side, result, over/under, result] */
  every: readonly unknown[] | null;
  /** [rule, side, line, price, result, tier] */
  picks: readonly (readonly [
    string,
    "over" | "under" | "home" | "away",
    number,
    number | null,
    number | null,
    string,
  ])[];
}
const laxResult = (r: unknown): Result | null =>
  r === 1 ? "win" : r === 0 ? "loss" : r === 0.5 ? "push" : null;

export function laxLines(games: LaxGameLike[], league: "clax" | "pll"): LinePick[] {
  return games.flatMap((g) => {
    const out: LinePick[] = [];
    const e = g.every;
    if (e) {
      const [margin, win, winR, ats, atsR, ou, ouR] = e as [
        number,
        "home" | "away",
        unknown,
        "home" | "away",
        unknown,
        "over" | "under",
        unknown,
      ];
      const ml = win === "home" ? g.mlHome : g.mlAway;
      const r = laxResult(winR);
      out.push({
        key: `${g.ref.id}-moneyline`,
        game: g.ref,
        market: "moneyline",
        side: win,
        line: null,
        price: ml,
        model: `by ${Math.abs(margin).toFixed(1)}`,
        stars: 0,
        every: true,
        result: r,
        units: ml === null ? 0 : unitsAt(r, ml),
        priced: ml !== null,
      });
      if (g.spread !== null)
        out.push({
          key: `${g.ref.id}-spread`,
          game: g.ref,
          market: "spread",
          side: ats,
          line: ats === "home" ? g.spread : -g.spread,
          price: null,
          stars: 0,
          every: true,
          result: laxResult(atsR),
          units: unitsAt(laxResult(atsR), -110),
          priced: true,
        });
      if (g.total !== null)
        out.push({
          key: `${g.ref.id}-total`,
          game: g.ref,
          market: "total",
          side: ou,
          line: g.total,
          price: null,
          stars: 0,
          every: true,
          result: laxResult(ouR),
          units: unitsAt(laxResult(ouR), -110),
          priced: true,
        });
    }
    g.picks.forEach(([rule, side, line, price, res, tier], i) => {
      const id = `${league}-${rule}`;
      const known = id in TIER_RULES;
      const lean = tier === "lean";
      const totals = side === "over" || side === "under";
      const r = laxResult(res);
      out.push({
        key: `${g.ref.id}-p${i}`,
        game: g.ref,
        market: totals ? "total" : league === "pll" ? "moneyline" : "spread",
        side,
        line: totals || league === "clax" ? line : null,
        price,
        stars: lean ? 0 : known ? starsOf(id as TierRuleId) : tier === "★★" ? 2 : 1,
        tracked: lean,
        rule: known ? id : undefined,
        ruleName: known ? undefined : (LAX_RULES[rule] ?? rule),
        every: false,
        result: r,
        units: unitsAt(r, price ?? -110),
        priced: true,
        backtest: g.ref.when < RULES_FROM.lacrosse,
      });
    });
    return out;
  });
}
const LAX_RULES: Record<string, string> = {
  "lean-total": "One total signal alone",
  "road-dog": "Unlucky road underdog",
  altitude: "Under at altitude",
  "faceoff-under": "Faceoff gap, under",
};

/* ---------- baseball ---------- */

interface MlbCallLike {
  game: HoopsGame;
  market: "moneyline" | "runLine" | "total";
  side: "home" | "away" | "over" | "under";
  line: number | null;
  price: number | null;
  chance: number;
  result: Result | null;
  units: number;
}
export function mlbLines(calls: MlbCallLike[]): LinePick[] {
  return calls.map((c): LinePick => {
    const game = hoopsRef(c.game);
    return {
      key: `${game.id}-${c.market}`,
      game,
      market: c.market === "runLine" ? "spread" : c.market,
      side: c.side,
      line: c.line,
      price: c.price,
      model: `${Math.round(100 * c.chance)}%`,
      stars: 0,
      every: true,
      result: c.result,
      units: c.units,
      priced: true,
    };
  });
}

/** The logged unders with their own rule (totals model, new home starter, wind in at Wrigley), at the total and price posted. */
export function mlbSpotLines(
  log: LivePick[],
  find: (gameId: string) => GameRef | undefined,
): LinePick[] {
  return log.flatMap((p): LinePick[] => {
    const rule = mlbSpotRule(p.tag);
    const game = rule && !p.dropped ? find(p.id.split("-")[0]) : undefined;
    if (!rule || !game) return [];
    return [
      {
        key: p.id,
        game,
        market: "total",
        side: "under",
        line: p.line,
        price: p.price ?? null,
        model: p.note,
        stars: starsOf(rule),
        rule,
        every: false,
        result: p.result,
        units: p.units ?? unitsAt(p.result, p.price ?? -110),
        priced: true,
        clv: p.clv,
      },
    ];
  });
}

interface CbaseLineLike {
  mlH: number | null;
  mlA: number | null;
  rl: number | null;
  rlH: number | null;
  rlA: number | null;
  tot: number | null;
  ov: number | null;
  un: number | null;
}
export interface CbaseGameLike {
  ref: GameRef;
  line: CbaseLineLike | null;
  m?: { p: number; t: number };
  /** The home side's chance of covering the run line. */
  cover?: number;
  picks: {
    k: "ml" | "rl" | "tot";
    side: "home" | "away" | "over" | "under";
    edge: number;
    price: number;
    line?: number;
    res?: "W" | "L" | "P";
  }[];
}
const WATCH = { ml: "moneyline", rl: "spread", tot: "total" } as const;
export function cbaseLines(games: CbaseGameLike[]): LinePick[] {
  return games.flatMap((g) => {
    const out: LinePick[] = [];
    const s = g.ref.status === "final" ? g.ref.score : null;
    const margin = s ? s[1] - s[0] : 0;
    const add = (
      market: LineMarket,
      side: LinePick["side"],
      line: number | null,
      price: number | null,
      model: string,
      v: number,
    ) => {
      const result: Result | null = !s ? null : v > 0 ? "win" : v < 0 ? "loss" : "push";
      out.push({
        key: `${g.ref.id}-${market}`,
        game: g.ref,
        market,
        side,
        line,
        price,
        model,
        stars: 0,
        every: true,
        result,
        units: unitsAt(result, price ?? -110),
        // a moneyline or run line is never near -110, so no price means no units
        priced: price !== null || market === "total",
      });
    };
    const o = g.line;
    if (o && g.m) {
      const home = g.m.p >= 0.5;
      add(
        "moneyline",
        home ? "home" : "away",
        null,
        home ? o.mlH : o.mlA,
        `${Math.round(100 * (home ? g.m.p : 1 - g.m.p))}% to win`,
        home ? margin : -margin,
      );
      if (o.rl !== null && g.cover !== undefined) {
        const h = g.cover >= 0.5;
        add(
          "spread",
          h ? "home" : "away",
          h ? o.rl : -o.rl,
          h ? o.rlH : o.rlA,
          `${Math.round(100 * (h ? g.cover : 1 - g.cover))}%`,
          h ? margin + o.rl : -margin - o.rl,
        );
      }
      if (o.tot !== null && g.m.t !== o.tot) {
        const over = g.m.t > o.tot;
        const runs = s ? s[0] + s[1] : 0;
        add(
          "total",
          over ? "over" : "under",
          o.tot,
          over ? o.ov : o.un,
          `${Math.abs(g.m.t - o.tot).toFixed(1)} runs off the line`,
          over ? runs - o.tot : o.tot - runs,
        );
      }
    }
    for (const p of g.picks) {
      const result: Result | null =
        p.res === "W" ? "win" : p.res === "L" ? "loss" : p.res === "P" ? "push" : null;
      out.push({
        key: `${g.ref.id}-w-${p.k}`,
        game: g.ref,
        market: WATCH[p.k],
        side: p.side,
        line: p.k === "ml" ? null : (p.line ?? null),
        price: p.price,
        model: `${Math.round(100 * p.edge)} pts over the opening price`,
        stars: 0,
        tracked: true,
        ruleName: "Watch pick: model well over the opening price",
        every: false,
        result,
        units: unitsAt(result, p.price),
        priced: true,
      });
    }
    return out;
  });
}
