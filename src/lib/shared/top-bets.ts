/**
 * The day's top bets (owner, Dec 27): every league's ★ picks for a day in one list, strongest first. The bet of
 * the day is the first of them, the top three and the top ten the head of the list.
 *
 * Order: more stars, then the rule's return per bet with one standard error taken off, so a long record beats
 * a lucky short one, then the earlier start. It's the rule that is graded, not a guess at the single game.
 * Each game's side, each game's total and each player shows once. From GAME_LIMIT_FROM a game's third bet can't
 * fill places 4 to 10 (research/roi/one_game_limit.md).
 */
import type { ShopRequest } from "./best-lines";
import { easternDayOf } from "./home-dates";
import type { LinePick, Result } from "./model-tabs";
import type { PropPick } from "./prop-picks";
import type { LogoLeague } from "./team-logos";
import { returnOf, TIER_RULES, type TierRule } from "./star-tiers";

export const TOP = 10;
export const PODIUM = 3;
/** The day's top bet is only the Bet of the day at ★★ or better (owner, Dec 28); on other days it's the top pick. */
export const BEST_STARS = 2;
export const isBestBet = (b: Pick<TopBet, "stars"> | undefined) => !!b && b.stars >= BEST_STARS;
/** The Bet of the day from a day's list, if it has one. */
export const bestOf = (list: TopBet[]): TopBet[] => (isBestBet(list[0]) ? list.slice(0, 1) : []);
/** Bets from one game in the top ten, below the top three. Days before the rule keep their lists. */
export const GAME_LIMIT = 2;
export const GAME_LIMIT_FROM = "2026-12-29";

export interface TopBet {
  key: string;
  league: LogoLeague;
  /** "" when the pick's file has no id. */
  gameId: string;
  when: string;
  away: string;
  home: string;
  /** Player props only. */
  player?: string;
  /** The team bet on, or the player's. */
  team?: string;
  /** Without the team or player: "+7.5", "ML", "Under 44.5", "Under 6.5 rebounds". */
  text: string;
  price: number | null;
  stars: 1 | 2 | 3;
  rule?: string;
  ruleName?: string;
  note?: string;
  result: Result | "void" | null;
  units: number;
  backtest?: boolean;
  /** A backtest of a rule still being tracked: counted and listed, but never in the day's top ten. */
  unranked?: true;
  /** An exhibition game: preseason, spring training or Summer League. */
  preseason?: true;
  /** Bets that share it are the same opinion: a game's side, a game's total, a player. */
  same: string;
  side: string;
  /** Games still to start: what to look for at every sportsbook. */
  shop?: ShopRequest;
}

/** The rule's return per bet, less one standard error; 0 for a rule without a record on file. */
export function sureReturn(rule: string | undefined): number {
  const r = rule ? (TIER_RULES as Record<string, TierRule>)[rule] : undefined;
  if (!r || !r.won || !r.lost) return 0;
  const n = r.won + r.lost;
  const win = (r.units + r.lost) / r.won;
  const mean = returnOf(r);
  return mean - Math.sqrt(((r.won * win * win + r.lost) / n - mean * mean) / n);
}

export const ruleOf = (b: Pick<TopBet, "rule">): TierRule | undefined =>
  b.rule ? (TIER_RULES as Record<string, TierRule>)[b.rule] : undefined;

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "PK");
const STATS: Record<string, string> = {
  "Pass yds": "passing yards",
  "Rec yds": "receiving yards",
  "Rush yds": "rushing yards",
  "Pass TDs": "passing touchdowns",
  "Rush+Rec yds": "rushing + receiving yards",
  "Tackles+Ast": "tackles + assists",
  "Reb+Ast": "rebounds + assists",
  "FGs made": "field goals made",
};

const bare = (id: string) => id.replace(/^espn-/, "");

export function topFromLines(league: LogoLeague, picks: LinePick[]): TopBet[] {
  return picks.flatMap((p): TopBet[] => {
    if (!p.stars || !p.game.when) return [];
    const total = p.market === "total";
    const team = p.side === "home" || p.side === "away" ? p.game[p.side] : undefined;
    const text =
      p.market === "moneyline"
        ? "ML"
        : total
          ? team
            ? `over ${p.line}`
            : `${p.side === "over" ? "Over" : "Under"} ${p.line}`
          : signed(p.line ?? 0);
    return [
      {
        key: `${league}|${bare(p.game.id)}|${p.market}|${p.side}`,
        league,
        gameId: p.game.id,
        when: p.game.when,
        away: p.game.away,
        home: p.game.home,
        team,
        text,
        price: p.price,
        stars: p.stars as 1 | 2 | 3,
        rule: p.rule,
        ruleName: p.ruleName,
        note: p.model,
        result: p.result,
        units: p.units,
        backtest: p.backtest,
        same: `${league}|${bare(p.game.id)}|${total ? `total${team ?? ""}` : "side"}`,
        side: p.side,
        ...(p.game.names && !p.result && !(total && team)
          ? { shop: { ...p.game.names, market: p.market, side: p.side } }
          : {}),
      },
    ];
  });
}

export function topFromProps(league: LogoLeague, picks: PropPick[]): TopBet[] {
  return picks.flatMap((p): TopBet[] => {
    if (!p.stars || !p.when) return [];
    const [away = "", home = ""] = p.game.split(/\s+(?:@|vs\.?)\s+/i);
    const who = p.player.toLowerCase().replace(/[^a-z]/g, "");
    const day = easternDayOf(p.when);
    return [
      {
        key: `${league}|${day}|${who}|${p.market}|${p.side}`,
        league,
        gameId: p.gameId ?? "",
        when: p.when,
        away,
        home,
        player: p.player,
        team: p.team,
        text: `${p.side === "over" ? "Over" : "Under"} ${p.line} ${STATS[p.market] ?? p.market.toLowerCase()}`,
        price: p.price,
        stars: p.stars as 1 | 2 | 3,
        rule: p.rule,
        ruleName: p.ruleName,
        note: p.note,
        result: p.result,
        units: p.units,
        backtest: p.backtest,
        same: `${league}|${day}|${who}`,
        side: `${p.market}|${p.side}`,
      },
    ];
  });
}

const opposite = (a: string, b: string) => {
  const flip: Record<string, string> = { over: "under", under: "over", home: "away", away: "home" };
  const [am, as] = a.includes("|") ? a.split("|") : ["", a];
  const [bm, bs] = b.includes("|") ? b.split("|") : ["", b];
  return am === bm && flip[as] === bs;
};

/** From this day a rebound under that the model and the strong rebound rule both like ranks by their joint record. */
const BOTH_FROM = "2026-12-29T10:00Z";
const BOTH = "nba-reb-both";
function bothAgree(bets: TopBet[]): Set<string> {
  const by = new Map<string, Set<string>>();
  for (const b of bets)
    if (b.rule && b.when >= BOTH_FROM) by.set(b.key, (by.get(b.key) ?? new Set()).add(b.rule));
  return new Set(
    [...by]
      .filter(([, r]) => r.has("nba-reb-strong") && (r.has("nba-prop") || r.has("nba-prop-strong")))
      .map(([k]) => k),
  );
}

/** Strongest first, one bet per opinion. Two rules just as strong on opposite sides drop out together. */
export function rankBets(bets: TopBet[]): TopBet[] {
  const grade = new Map<string | undefined, number>();
  for (const b of bets) if (!grade.has(b.rule)) grade.set(b.rule, sureReturn(b.rule));
  const both = bothAgree(bets);
  const strength = (b: TopBet) =>
    Math.max(grade.get(b.rule)!, both.has(b.key) ? sureReturn(BOTH) : 0);
  const sorted = [...bets].sort(
    (a, b) =>
      b.stars - a.stars ||
      strength(b) - strength(a) ||
      Number(!!a.backtest) - Number(!!b.backtest) ||
      a.when.localeCompare(b.when) ||
      a.key.localeCompare(b.key),
  );
  const first = new Map<string, TopBet>();
  const clash = new Set<string>();
  for (const b of sorted) {
    const had = first.get(b.same);
    if (!had) first.set(b.same, b);
    else if (had.stars === b.stars && opposite(had.side, b.side)) clash.add(b.same);
  }
  return [...first.values()]
    .filter((b) => !clash.has(b.same))
    .map((b) =>
      both.has(b.key)
        ? { ...b, note: [b.note, "Both rebound rules agree"].filter(Boolean).join(" · ") }
        : b,
    );
}

/** Every day's bets in order, by Eastern date. */
export function betsByDay(bets: TopBet[]): Map<string, TopBet[]> {
  const by = new Map<string, TopBet[]>();
  for (const b of bets) {
    const day = easternDayOf(b.when);
    const list = by.get(day);
    if (list) list.push(b);
    else by.set(day, [b]);
  }
  for (const [day, list] of by) by.set(day, rankBets(list.filter((b) => !b.unranked)));
  return by;
}

export interface TopRecord {
  won: number;
  lost: number;
  pushed: number;
  units: number;
}
export function topRecord(bets: Pick<TopBet, "result" | "units">[]): TopRecord {
  const r: TopRecord = { won: 0, lost: 0, pushed: 0, units: 0 };
  for (const b of bets) {
    if (b.result === "win") r.won += 1;
    else if (b.result === "loss") r.lost += 1;
    else if (b.result === "push") r.pushed += 1;
    else continue;
    r.units += b.units;
  }
  return r;
}

/* ---------- each day's saved list (props-site picks/top/<year>.json, scripts/top/save-top.ts) ---------- */

/** A day's top ten as it stood when its games started: `at` is the last save. */
export interface SavedDay {
  at: string;
  bets: TopBet[];
}
export interface TopFile {
  updated: string;
  days: Record<string, SavedDay>;
}

/** A saved bet with its result, once the league's own grading has one. */
export function withResults(saved: TopBet[], now: TopBet[]): TopBet[] {
  const by = new Map(now.map((b) => [b.key, b]));
  return saved.map((b) => {
    const n = b.result ? undefined : by.get(b.key);
    return n?.result ? { ...b, result: n.result, units: n.units } : b;
  });
}

const sameGame = (a: TopBet, b: TopBet) =>
  a.league === b.league && a.away === b.away && a.home === b.home;

/** Adds the strongest bets to a list until it's ten long, with GAME_LIMIT a game below the top three. */
function fill(kept: TopBet[], next: TopBet[]): TopBet[] {
  const list = [...kept];
  for (const b of next) {
    if (list.length >= TOP) break;
    const full =
      list.length >= PODIUM &&
      easternDayOf(b.when) >= GAME_LIMIT_FROM &&
      list.filter((x) => sameGame(x, b)).length >= GAME_LIMIT;
    if (!full) list.push(b);
  }
  return list;
}

/**
 * A day's top ten. A bet can join or leave the list only until its game starts: the started ones are the saved
 * ones, and the strongest bets still to start fill what's left. Without a saved list it's simply today's ranking.
 */
export function dayTop(ranked: TopBet[], saved: SavedDay | undefined, now: number): TopBet[] {
  if (!saved) return fill([], ranked);
  const started = (b: TopBet) => Date.parse(b.when) <= now;
  const kept = withResults(saved.bets.filter(started), ranked);
  const have = new Set(kept.map((b) => b.same));
  const filled = fill(
    kept,
    ranked.filter((b) => !started(b) && !have.has(b.same)),
  );
  // once every game has started the order is final, even if a rule is regraded later
  if (filled.length === kept.length) return kept;
  const list = rankBets(filled);
  // the bet of the day stays number one once its game has started, whatever is posted later; a ★ top pick gives way
  const first = saved.bets[0];
  if (!isBestBet(first) || !started(first)) return list;
  return [...list.filter((b) => b.key === first.key), ...list.filter((b) => b.key !== first.key)];
}

/** Every day's top ten: the saved list where there is one, else today's rules on that day's lines. */
export function topDays(
  bets: TopBet[],
  file: TopFile | null | undefined,
  now: number,
): Map<string, { bets: TopBet[]; saved: boolean }> {
  const ranked = betsByDay(bets);
  const out = new Map<string, { bets: TopBet[]; saved: boolean }>();
  for (const day of new Set([...ranked.keys(), ...Object.keys(file?.days ?? {})])) {
    const saved = file?.days[day];
    out.set(day, { bets: dayTop(ranked.get(day) ?? [], saved, now), saved: Boolean(saved) });
  }
  return out;
}

/**
 * What the save job keeps: the days around now, each bet from before its start, with results filled in. A bet
 * that had already started when its day was first saved never gets in.
 */
export function saveTop(file: TopFile | null, bets: TopBet[], now: number): TopFile {
  const at = new Date(now).toISOString();
  const days = { ...file?.days };
  // a league that didn't load this time keeps the bets saved for it before
  const loaded = new Set(bets.map((b) => b.league));
  const missing = Object.values(days).flatMap((d) => d.bets.filter((b) => !loaded.has(b.league)));
  const ranked = betsByDay([...bets, ...missing]);
  const today = easternDayOf(now);
  for (const [day, list] of ranked) {
    if (day < today) continue;
    const old = days[day];
    const top = dayTop(list, old ?? { at, bets: [] }, now);
    if (top.length) days[day] = { at, bets: top };
  }
  for (const [day, d] of Object.entries(days))
    if (d.bets.some((b) => !b.result))
      days[day] = { ...d, bets: withResults(d.bets, ranked.get(day) ?? []) };
  return { updated: at, days };
}
