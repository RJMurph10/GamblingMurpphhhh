#!/usr/bin/env node
/**
 * NFL player-prop prices from The Odds API (free plan: 500 credits a month): DraftKings' (ESPN shows its
 * lines but not its prices; this fills the prices in) and the best price at the big books on each line.
 *
 * One pull = 6 markets × 1 bookmaker group = 6 credits per game. The Odds API charges per group of up to
 * 10 bookmakers, so asking for every big book costs the same as asking for DraftKings alone. The events
 * list is free.
 *   <out>/<YYYY-MM-DDTHH>.json  [{ home, away, commence, at,
 *     props: [[player, market, line, over, under]]            DraftKings
 *     bp: [[player, market, line, over, its book, under, its book]]   best at the big books (book names)
 *     others: [[player, market, line, over, under, book tag]] }]      where DraftKings has no priced line
 *
 *   ODDS_API_KEY=... node scripts/line-history/odds-api-nfl.mjs --out props-site/nfl/odds-api --hours 60
 */
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const args = process.argv.slice(2);
const opt = (n, d) => {
  const i = args.indexOf(`--${n}`);
  return i >= 0 ? args[i + 1] : d;
};
const OUT = opt("out", "props-site/nfl/odds-api");
const HOURS = Number(opt("hours", "60"));
const KEEP = Number(opt("keep", "60")); // stop if the month's remaining credits would drop below this
const KEY = process.env.ODDS_API_KEY;
const BASE = "https://api.the-odds-api.com/v4/sports/americanfootball_nfl";

export const MARKETS = {
  player_pass_yds: "Pass yds",
  player_pass_attempts: "Pass att",
  player_pass_completions: "Completions",
  player_rush_yds: "Rush yds",
  player_reception_yds: "Rec yds",
  player_receptions: "Receptions",
};
const COST = Object.keys(MARKETS).length;

/**
 * The big books the site shops at that the Odds API's free plan carries (Caesars and Fanatics are on paid
 * plans only; bet365 isn't listed in the US): one bookmaker group, so no extra credits. The names match
 * the SportsGameOdds pull's best-price labels (sgo-nfl-props.mjs BOOK_NAMES); the tags its other-book ones.
 */
export const BOOKS = {
  draftkings: ["DraftKings", "DK"],
  fanduel: ["FanDuel", "FD"],
  betmgm: ["BetMGM", "MGM"],
  espnbet: ["theScore Bet", "theScore"],
  hardrockbet: ["Hard Rock", "HR"],
};

const pay = (p) => (p > 0 ? p / 100 : 100 / -p);

/** One bookmaker's priced lines: Map "player|market|line" → [player, market, line, over, under]. */
export function linesOf(bookmaker) {
  const pairs = new Map();
  for (const m of bookmaker?.markets ?? []) {
    const label = MARKETS[m.key];
    if (!label) continue;
    for (const o of m.outcomes ?? []) {
      if (!o.description || o.point == null) continue;
      const k = `${o.description}|${label}|${o.point}`;
      const p = pairs.get(k) ?? [o.description, label, o.point, null, null];
      if (o.name === "Over") p[3] = o.price;
      else if (o.name === "Under") p[4] = o.price;
      pairs.set(k, p);
    }
  }
  for (const [k, p] of pairs) if (p[3] == null && p[4] == null) pairs.delete(k);
  return pairs;
}

/** An event's DraftKings lines, the best price per side at the big books, and other books' lines DraftKings lacks. */
export function pricesOf(body) {
  const byBook = new Map(
    (body?.bookmakers ?? []).filter((b) => BOOKS[b.key]).map((b) => [b.key, linesOf(b)]),
  );
  const dk = byBook.get("draftkings") ?? new Map();
  const props = [...dk.values()];
  const best = new Map();
  for (const [key, lines] of byBook)
    for (const [k, [name, label, line, o, u]] of lines) {
      const row = best.get(k) ?? [name, label, line, null, null, null, null];
      if (o != null && (row[3] == null || pay(o) > pay(row[3])))
        [row[3], row[4]] = [o, BOOKS[key][0]];
      if (u != null && (row[5] == null || pay(u) > pay(row[5])))
        [row[5], row[6]] = [u, BOOKS[key][0]];
      best.set(k, row);
    }
  // player / market pairs DraftKings prices on both sides (at any line)
  const have = new Set(
    props.filter((r) => r[3] != null && r[4] != null).map((r) => `${r[0]}|${r[1]}`),
  );
  const others = new Map();
  for (const [key, lines] of byBook) {
    if (key === "draftkings") continue;
    for (const [k, r] of lines)
      if (r[3] != null && r[4] != null && !have.has(`${r[0]}|${r[1]}`) && !others.has(k))
        others.set(k, [...r, BOOKS[key][1]]);
  }
  return { props, bp: [...best.values()], others: [...others.values()] };
}

async function get(path, params = {}) {
  const q = new URLSearchParams({ apiKey: KEY, ...params });
  const res = await fetch(`${BASE}${path}?${q}`);
  const left = Number(res.headers.get("x-requests-remaining"));
  if (!res.ok) throw new Error(`${res.status} ${path}: ${(await res.text()).slice(0, 200)}`);
  return { body: await res.json(), left: Number.isFinite(left) ? left : null };
}

async function main() {
  if (!KEY) {
    console.log("ODDS_API_KEY is not set; nothing to do.");
    return;
  }
  const now = Date.now();
  const { body: events, left: start } = await get("/events");
  const soon = events
    .filter((e) => {
      const t = Date.parse(e.commence_time);
      return t > now && t <= now + HOURS * 3_600_000;
    })
    .sort((a, b) => a.commence_time.localeCompare(b.commence_time));
  console.log(
    `${soon.length} games in the next ${HOURS}h; ${start ?? "?"} credits left this month`,
  );
  let left = start;
  const games = [];
  for (const e of soon) {
    if (left != null && left - COST < KEEP) {
      console.log(`stopping: ${left} credits left`);
      break;
    }
    const r = await get(`/events/${e.id}/odds`, {
      bookmakers: Object.keys(BOOKS).join(","),
      markets: Object.keys(MARKETS).join(","),
      oddsFormat: "american",
    });
    left = r.left ?? left;
    const { props, bp, others } = pricesOf(r.body);
    const books = (r.body.bookmakers ?? []).map((b) => b.key).join(", ");
    games.push({
      home: e.home_team,
      away: e.away_team,
      commence: e.commence_time,
      at: new Date().toISOString(),
      props,
      bp,
      others,
    });
    console.log(
      `${e.away_team} @ ${e.home_team}: ${props.length} DraftKings lines, ${bp.length} best prices, ${others.length} other-book lines [${books}] (${left ?? "?"} credits left)`,
    );
  }
  if (!games.length) return;
  await mkdir(OUT, { recursive: true });
  const name = new Date().toISOString().slice(0, 13);
  await writeFile(join(OUT, `${name}.json`), JSON.stringify(games));
  console.log(`saved ${games.length} games to ${join(OUT, `${name}.json`)}`);
}

if (import.meta.url === `file://${process.argv[1]}`)
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
