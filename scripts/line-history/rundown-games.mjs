#!/usr/bin/env node
/**
 * Every big book's full-game moneyline, spread and total from The Rundown (free plan: 20,000 data points a
 * day, 200,000 a month, 1 request a second; pre-game main lines; no props). Books on the free plan:
 * DraftKings, FanDuel, BetMGM, Caesars, theScore Bet and Hard Rock.
 *
 * Writes one snapshot in the same shape as odds-api-games.mjs, so merge-best-lines.mjs and
 * save-market-games.mjs take it as they are:
 *   <out>/<YYYY-MM-DDTHH>.json  { at, sport, source: "rundown", dataPoints, games: [{ id, home, away, commence,
 *     books: [{ key, spread: [home point, home price, away price] | null, total: [point, over, under] | null,
 *               ml: [home, away] | null }] }] }
 *
 * Costs about 15–20 data points a game (one per price) plus 2 per game listed. Stops when the day's or the
 * month's remaining points fall under --keep / --keep-month.
 *
 *   RUNDOWN_API_KEY=… node rundown-games.mjs --league nba --days 0 --out pull/rundown/nba
 */
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const args = process.argv.slice(2);
const opt = (name, dflt) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] != null ? args[i + 1] : dflt;
};

export const SPORTS = { cfb: 1, nfl: 2, mlb: 3, nba: 4, cbb: 5, nhl: 6, wnba: 8 };
/**
 * Playoffs, spring training and the like are sports of their own there (checked January 1, 2027), so each is asked for
 * beside the league while it could be on. A day with no games costs no points. [sport, first and last day (MMDD)].
 */
const EXTRA = {
  nfl: [
    [26, 110, 220], // playoffs
    [25, 725, 910], // preseason
  ],
  nba: [
    [24, 410, 630], // playoffs
    [23, 925, 1025], // preseason
    [32, 701, 725], // Summer League
  ],
  nhl: [
    [28, 410, 630], // playoffs
    [27, 915, 1010], // preseason
  ],
  mlb: [
    [30, 215, 331], // spring training
    [31, 925, 1110], // playoffs
  ],
};
/** Every sport number a league's games can be under on a day ("2027-01-16"). */
export function sportsOn(league, day) {
  const k = Number(day.slice(5).replace("-", ""));
  return [
    SPORTS[league],
    ...(EXTRA[league] ?? []).filter(([, from, to]) => k >= from && k <= to).map(([id]) => id),
  ];
}
/** The Rundown's book ids → the keys the site's line files use. */
export const BOOKS = {
  19: "draftkings",
  23: "fanduel",
  22: "betmgm",
  35: "caesars",
  24: "espnbet",
  28: "hardrockbet",
};
const BASE = "https://therundown.io/api/v2";
const KEY = process.env.RUNDOWN_API_KEY;
const LEAGUE = opt("league", "");
const DAYS = opt("days", "0")
  .split(",")
  .map(Number)
  .filter((n) => Number.isFinite(n));
const OUT = opt("out", "");
const KEEP_DAY = Number(opt("keep", "2000"));
const KEEP_MONTH = Number(opt("keep-month", "20000"));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** The ET calendar day `n` days from now (The Rundown's dates are days at the given UTC offset). */
export function etDay(n, now = Date.now()) {
  const et = new Date(now - 5 * 3_600_000 + n * 86_400_000);
  return et.toISOString().slice(0, 10);
}

/** Names The Rundown spells differently from ESPN and the other books. */
const RENAME = { "Portland Trailblazers": "Portland Trail Blazers" };

/** "Montreal" + "Canadiens" → "Montreal Canadiens". */
export const teamName = (t) => {
  const n = [t?.name, t?.mascot].filter(Boolean).join(" ").trim();
  return RENAME[n] ?? n;
};

/** One event's books, in the site's FullBookLine shape (home first). */
export function booksOf(event) {
  const home = event.teams?.find((t) => t.is_home);
  const away = event.teams?.find((t) => t.is_away ?? !t.is_home);
  const homeName = teamName(home);
  const awayName = teamName(away);
  const raw = (t) => [t?.name, t?.mascot].filter(Boolean).join(" ").trim().toLowerCase();
  const by = new Map();
  const book = (id) => {
    const key = BOOKS[id];
    if (!key) return null;
    if (!by.has(key)) by.set(key, { key, spread: null, total: null, ml: null, _sp: {}, _tot: {} });
    return by.get(key);
  };
  const side = (p) => {
    const n = String(p?.name ?? "").toLowerCase();
    if (n === homeName.toLowerCase() || n === raw(home)) return "home";
    if (n === awayName.toLowerCase() || n === raw(away)) return "away";
    if (n === "over") return "over";
    if (n === "under") return "under";
    // a participant named a little differently: match on the nickname
    if (home?.mascot && n.endsWith(String(home.mascot).toLowerCase())) return "home";
    if (away?.mascot && n.endsWith(String(away.mascot).toLowerCase())) return "away";
    return null;
  };
  for (const m of event.markets ?? []) {
    if (m.period_id !== 0) continue;
    for (const p of m.participants ?? []) {
      const s = side(p);
      if (!s) continue;
      for (const line of p.lines ?? []) {
        for (const [id, pr] of Object.entries(line.prices ?? {})) {
          if (pr?.is_main_line === false || !Number.isFinite(pr?.price)) continue;
          const b = book(id);
          if (!b) continue;
          const v = line.value == null ? null : Number(line.value);
          if (m.market_id === 1 && (s === "home" || s === "away")) {
            b.ml ??= [null, null];
            b.ml[s === "home" ? 0 : 1] = pr.price;
          } else if (m.market_id === 2 && (s === "home" || s === "away") && Number.isFinite(v)) {
            b._sp[s] = [v, pr.price];
          } else if (m.market_id === 3 && (s === "over" || s === "under") && Number.isFinite(v)) {
            b._tot[s] = [v, pr.price];
          }
        }
      }
    }
  }
  const out = [];
  for (const b of by.values()) {
    // only complete pairs: both sides priced, at mirrored points (spread) or the same point (total)
    const { home: h, away: a } = b._sp;
    if (h && a && h[0] === -a[0]) b.spread = [h[0], h[1], a[1]];
    const { over: o, under: u } = b._tot;
    if (o && u && o[0] === u[0]) b.total = [o[0], o[1], u[1]];
    if (b.ml && (b.ml[0] == null || b.ml[1] == null)) b.ml = null;
    delete b._sp;
    delete b._tot;
    if (b.spread || b.total || b.ml) out.push(b);
  }
  return { home: homeName, away: awayName, books: out };
}

async function main() {
  if (!SPORTS[LEAGUE] || !OUT) {
    console.error(
      "usage: rundown-games.mjs --league nfl|cfb|nba|cbb|nhl|mlb|wnba --days 0,1 --out <dir>",
    );
    process.exit(1);
  }
  if (!KEY) {
    console.log("RUNDOWN_API_KEY isn't set; nothing pulled");
    return;
  }
  const games = new Map();
  let points = 0;
  const asks = DAYS.flatMap((n) => sportsOn(LEAGUE, etDay(n)).map((sport) => [sport, etDay(n)]));
  for (const [i, [sport, day]] of asks.entries()) {
    if (i) await sleep(1_200); // the free plan allows 1 request a second
    const url = `${BASE}/sports/${sport}/events/${day}?offset=300&market_ids=1,2,3&affiliate_ids=${Object.keys(BOOKS).join(",")}&main_line=true`;
    let res;
    for (let tries = 0; tries < 3; tries++) {
      res = await fetch(url, { headers: { "X-TheRundown-Key": KEY } });
      if (res.status !== 429) break;
      await sleep(1_500);
    }
    if (!res.ok) {
      console.error(`${LEAGUE} ${day} (sport ${sport}): HTTP ${res.status}`);
      continue;
    }
    const used = Number(res.headers.get("x-datapoints") ?? 0);
    const leftDay = Number(res.headers.get("x-datapoints-remaining") ?? Infinity);
    const leftMonth = Number(res.headers.get("x-datapoints-monthly-remaining") ?? Infinity);
    points += used;
    const body = await res.json();
    for (const e of body.events ?? []) {
      // games that haven't started (a started game's prices are live, not pre-game)
      if (!(Date.parse(e.event_date) > Date.now())) continue;
      const { home, away, books } = booksOf(e);
      if (!home || !away || !books.length) continue;
      games.set(e.event_id, { id: e.event_id, home, away, commence: e.event_date, books });
    }
    console.log(
      `${LEAGUE} ${day} (sport ${sport}): ${(body.events ?? []).length} games listed, ${used} points (${leftDay} left today, ${leftMonth} this month)`,
    );
    if (leftDay < KEEP_DAY || leftMonth < KEEP_MONTH) {
      console.log(`${LEAGUE}: stopping, keeping ${KEEP_DAY} a day / ${KEEP_MONTH} a month`);
      break;
    }
  }
  if (!games.size) {
    console.log(`${LEAGUE}: no upcoming games with lines`);
    return;
  }
  const at = new Date().toISOString();
  await mkdir(OUT, { recursive: true });
  const file = join(OUT, `${at.slice(0, 13)}.json`);
  await writeFile(
    file,
    JSON.stringify({
      at,
      sport: LEAGUE,
      source: "rundown",
      dataPoints: points,
      games: [...games.values()],
    }),
  );
  console.log(`${LEAGUE}: ${games.size} games with lines → ${file}`);
}

if (import.meta.url === `file://${process.argv[1]}`)
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
