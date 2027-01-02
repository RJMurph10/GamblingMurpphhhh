/**
 * The day's top bets (owner, Dec 27): every league's ★ picks for a day in one list, strongest first. The bet of
 * the day is the first of them, the top three and the top ten the head of the list.
 *
 * Order: more stars, then the rule's return per bet with one standard error taken off, so a long record beats
 * a lucky short one, then the model's number
 * for the single bet where that has picked better than the start time did (tieOrder in prop-picks.ts), then the earlier
 * start. It's the rule that is graded, not a guess at the single game.
 * Each game's side, each game's total and each player shows once. From GAME_LIMIT_FROM a game's third bet can't
 * fill places 4 to 10 (research/roi/one_game_limit.md).
 */
import type { ShopRequest } from "./best-lines";
import { easternDayOf } from "./home-dates";
import type { BookedAt } from "./books";
import { bookedAt, type LinePick, type Result } from "./model-tabs";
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

/** From this day only the Bet of the day locks; the rest of the top three moves until each game starts (owner, Jan 1). */
export const LIVE_TOP3_FROM = "2027-01-02";
/** How many of a day's bets the morning lock holds. */
const lockSize = (day: string) => (day >= LIVE_TOP3_FROM ? 1 : PODIUM);

/** The best number and price for a bet at one moment, with every book that had it. */
export interface Quote {
  at: string;
  /** Null on a moneyline. */
  line: number | null;
  price: number | null;
  books: string[];
}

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
  /** The book the price was saved from, when we know it. */
  book?: string;
  /** The best price before the game started and every book that had it. Shown, not graded: `price` is. */
  at?: BookedAt;
  /** Top three only, from the save job: when it first made the list, and the last look before its game started. */
  seen?: Quote;
  close?: Quote;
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
  /** A second model likes the same bet: the rule record it ranks by instead. */
  backing?: string;
  /** Orders bets under one rule that are otherwise equal, higher first (tieOrder in prop-picks.ts). */
  order?: number;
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
        at: bookedAt(p),
        stars: p.stars as 1 | 2 | 3,
        rule: p.rule,
        ruleName: p.ruleName,
        note: p.model,
        result: p.result,
        units: p.units,
        backtest: p.backtest,
        same: `${league}|${bare(p.game.id)}|${total ? `total${team ?? ""}` : "side"}`,
        side: p.side,
        ...(p.game.names && !(total && team)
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
        book: p.book,
        stars: p.stars as 1 | 2 | 3,
        rule: p.rule,
        ruleName: p.ruleName,
        note: p.note,
        result: p.result,
        units: p.units,
        backtest: p.backtest,
        ...(p.backing ? { backing: p.backing } : {}),
        ...(p.order !== undefined ? { order: p.order } : {}),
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
    Math.max(
      grade.get(b.rule)!,
      both.has(b.key) ? sureReturn(BOTH) : 0,
      b.backing ? sureReturn(b.backing) : 0,
    );
  const sorted = [...bets].sort(
    (a, b) =>
      b.stars - a.stars ||
      strength(b) - strength(a) ||
      Number(!!a.backtest) - Number(!!b.backtest) ||
      (b.order ?? 0) - (a.order ?? 0) ||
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
  /** The bet of the day once it's locked (the whole top three before LIVE_TOP3_FROM): nothing replaces it. */
  locked?: { at: string; keys: string[] };
}

/** The bet of the day locks at 11 AM Eastern, or 90 minutes before it starts. */
export const LOCK_HOUR = 11;
const LOCK_LEAD = 90 * 60_000;
const easternHour = (t: number) =>
  Number(
    new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      hourCycle: "h23",
      timeZone: "America/New_York",
    }).format(new Date(t)),
  );
/** Only the bets that will lock hurry it: an early game further down can't become the bet of the day once it's started. */
const startsSoon = (top: TopBet[], now: number) =>
  top
    .slice(0, top[0] ? lockSize(easternDayOf(top[0].when)) : 0)
    .some((b) => Date.parse(b.when) - LOCK_LEAD <= now);
export const lockDue = (day: string, top: TopBet[], now: number) =>
  easternDayOf(now) === day && (easternHour(now) >= LOCK_HOUR || startsSoon(top, now));

/**
 * Whether the lock should still wait for the morning load (.github/workflows/morning-load.yml), so it has every league's
 * picks to choose from. It waits until noon Eastern at most, and never for a day with an early game.
 */
export const waitForLoad = (loadedDay: string | null | undefined, top: TopBet[], now: number) =>
  loadedDay !== easternDayOf(now) && easternHour(now) < LOCK_HOUR + 1 && !startsSoon(top, now);

/** Locks what's on top when it's time. Waits for a ★★ or better number one. */
function lock(day: string, d: SavedDay, now: number, loadedDay?: string | null): SavedDay {
  if (!isBestBet(d.bets[0]) || !lockDue(day, d.bets, now)) return d;
  if (!d.locked && loadedDay !== undefined && waitForLoad(loadedDay, d.bets, now)) return d;
  const keys = d.bets.slice(0, lockSize(day)).map((b) => b.key);
  if (d.locked && d.locked.keys.length >= keys.length) return d;
  return { ...d, locked: { at: d.locked?.at ?? new Date(now).toISOString(), keys } };
}
export interface TopFile {
  updated: string;
  days: Record<string, SavedDay>;
}

/** A saved bet with its result, once the league's own grading has one. */
export function withResults(saved: TopBet[], now: TopBet[]): TopBet[] {
  const by = new Map(now.map((b) => [b.key, b]));
  return saved.map((b) => {
    const n = by.get(b.key);
    // lists saved before they kept the sportsbook take it from the league's own line
    const at = b.at ?? (b.book ? undefined : n?.at);
    return {
      ...b,
      ...(at ? { at } : {}),
      ...(!b.result && n?.result ? { result: n.result, units: n.units } : {}),
    };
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
 * A day's top ten. The locked bets stay on top as they were posted. Below them a bet can join or leave only until
 * its game starts: the started ones are the saved ones, and the strongest bets still to start fill what's left. Without a saved list it's simply today's ranking.
 */
export function dayTop(ranked: TopBet[], saved: SavedDay | undefined, now: number): TopBet[] {
  if (!saved) return fill([], ranked);
  const one = ranked[0] ?? saved.bets[0];
  if (one && easternDayOf(one.when) >= LIVE_TOP3_FROM) return liveTop(ranked, saved, now);
  const started = (b: TopBet) => Date.parse(b.when) <= now;
  const place = (b: TopBet) => {
    const i = saved.locked?.keys.indexOf(b.key) ?? -1;
    return i < 0 ? PODIUM : i;
  };
  const isLocked = (b: TopBet) => place(b) < PODIUM;
  const kept = withResults(
    saved.bets.filter((b) => started(b) || isLocked(b)),
    ranked,
  );
  const have = new Set(kept.map((b) => b.same));
  const filled = fill(
    kept,
    ranked.filter((b) => !started(b) && !have.has(b.same)),
  );
  // once every game has started the order is final, even if a rule is regraded later
  if (filled.length === kept.length) return kept;
  const list = [
    ...filled.filter(isLocked).sort((a, b) => place(a) - place(b)),
    ...rankBets(filled.filter((b) => !isLocked(b))),
  ];
  if (saved.locked) return list;
  // the bet of the day stays number one once its game has started, whatever is posted later; a ★ top pick gives way
  const first = saved.bets[0];
  if (!isBestBet(first) || !started(first)) return list;
  return [...list.filter((b) => b.key === first.key), ...list.filter((b) => b.key !== first.key)];
}

/**
 * A day whose top three is live. The Bet of the day stays once it's locked. Each other place goes to the strongest bet
 * still to start, until the bet in it starts: then that place is taken for good, win or lose. So the record is the
 * three bets that were up when their own games began, never more, and a game already on can't join.
 */
function liveTop(ranked: TopBet[], saved: SavedDay, now: number): TopBet[] {
  const started = (b: TopBet) => Date.parse(b.when) <= now;
  const lockedKey = saved.locked?.keys[0];
  const head = saved.bets.slice(0, PODIUM);
  const inHead = new Set(head.map((b) => b.key));
  const kept = withResults(
    saved.bets.filter((b) => started(b) || b.key === lockedKey),
    ranked,
  );
  const have = new Set(kept.map((b) => b.same));
  const open = ranked.filter((b) => !started(b) && !have.has(b.same));
  const held = kept.filter((b) => b.key === lockedKey || inHead.has(b.key));
  const podium = [...held, ...open.slice(0, PODIUM - held.length)];
  // nothing left to take a place: the bet that had it keeps it, so a started bet can't move up
  for (const b of head)
    if (podium.length < PODIUM && !podium.some((x) => x.same === b.same)) podium.push(b);
  const taken = new Set(podium.map((b) => b.same));
  const rest = fill(
    [...podium, ...kept.filter((b) => !taken.has(b.same))],
    open.filter((b) => !taken.has(b.same)),
  ).slice(podium.length);
  const first =
    podium.find((b) => b.key === lockedKey) ??
    podium.find((b) => b.key === head[0]?.key && started(b) && isBestBet(b));
  // once the whole list has started its order is final
  if ([...podium, ...rest].every(started)) return [...podium, ...rest];
  return [
    ...(first ? [first] : []),
    ...rankBets(podium.filter((b) => b !== first)),
    ...rankBets(rest),
  ];
}

/** Every day's top ten: the saved list where there is one, else today's rules on that day's lines. */
export function topDays(
  bets: TopBet[],
  file: TopFile | null | undefined,
  now: number,
): Map<string, { bets: TopBet[]; saved: boolean; lockedAt?: string }> {
  const ranked = betsByDay(bets);
  const out = new Map<string, { bets: TopBet[]; saved: boolean; lockedAt?: string }>();
  for (const day of new Set([...ranked.keys(), ...Object.keys(file?.days ?? {})])) {
    const saved = file?.days[day];
    out.set(day, {
      bets: dayTop(ranked.get(day) ?? [], saved, now),
      saved: Boolean(saved),
      lockedAt: saved?.locked?.at,
    });
  }
  return out;
}

/**
 * What the save job keeps: the days around now, each bet from before its start, with results filled in. A bet
 * that had already started when its day was first saved never gets in.
 */
export function saveTop(
  file: TopFile | null,
  bets: TopBet[],
  now: number,
  /** The day the morning load last finished; null when it never has, left out to lock on time alone. */
  loadedDay?: string | null,
): TopFile {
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
    if (!top.length) continue;
    const next = lock(day, { ...old, at, bets: top }, now, loadedDay);
    // nothing new: keep the old time, so a quiet run saves nothing
    const same = old && JSON.stringify({ ...next, at: old.at }) === JSON.stringify(old);
    days[day] = same ? old : next;
  }
  for (const [day, d] of Object.entries(days))
    if (d.bets.some((b) => !b.result))
      days[day] = { ...d, bets: withResults(d.bets, ranked.get(day) ?? []) };
  return { updated: at, days };
}

/** What the card says about the lock: its time, null while it's still open, undefined when it no longer matters. */
export function lockNote(
  day: { bets: TopBet[]; lockedAt?: string } | undefined,
  now: number | null,
): string | null | undefined {
  const top = day?.bets[0];
  if (!top || !now) return undefined;
  if (day.lockedAt) return day.lockedAt;
  // once it's due (or the bet has started) a missing lock only means the save job is late
  return Date.parse(top.when) > now && !lockDue(easternDayOf(top.when), day.bets, now)
    ? null
    : undefined;
}

/** Did the market move our way between making the top three and the start? The number first, then the price. */
export function quoteMove(b: TopBet): "better" | "worse" | "same" | null {
  const [a, z] = [b.seen, b.close];
  if (!a || !z) return null;
  if (a.line !== null && z.line !== null && a.line !== z.line) {
    // we wanted it low on an over, high on an under or a spread
    const over = /^over\b/i.test(b.text);
    return (over ? a.line < z.line : a.line > z.line) ? "better" : "worse";
  }
  if (a.price === null || z.price === null) return null;
  const pays = (p: number) => (p > 0 ? p / 100 : 100 / -p);
  const d = pays(a.price) - pays(z.price);
  return Math.abs(d) < 1e-9 ? "same" : d > 0 ? "better" : "worse";
}

export interface Scorecard {
  since: string;
  record: TopRecord;
  /** Graded and waiting, newest first. */
  bets: { day: string; bet: TopBet }[];
  better: number;
  worse: number;
  same: number;
}
/** The top three as posted: only days the job saved before the games, and only bets whose games have started. */
export function scorecard(
  files: (TopFile | null | undefined)[],
  now: number,
  n: number = PODIUM,
): Scorecard | null {
  const bets = files
    .flatMap((f) => Object.entries(f?.days ?? {}))
    .flatMap(([day, d]) => d.bets.slice(0, n).map((bet) => ({ day, bet })))
    .filter(({ bet }) => Date.parse(bet.when) <= now)
    .sort((a, b) => b.bet.when.localeCompare(a.bet.when));
  if (!bets.length) return null;
  const count = (m: string) => bets.filter(({ bet }) => quoteMove(bet) === m).length;
  return {
    since: bets.reduce((a, b) => (b.day < a ? b.day : a), bets[0].day),
    record: topRecord(bets.map((b) => b.bet)),
    bets,
    better: count("better"),
    worse: count("worse"),
    same: count("same"),
  };
}
