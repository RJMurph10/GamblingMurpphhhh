/**
 * Past MLB seasons for the team pages' season picker: every game's final score with the closing run
 * line, total and moneylines. One JSON file per season in src/data/mlb/seasons/.
 *
 * Sources (local files, not fetched): sbr_mlb.csv (SportsBookReview archive: scores for every game,
 * closing lines through 2021, run lines from 2014) and odds_flat.csv (six books' opening/closing
 * lines 2021-2025; DraftKings' close preferred, then FanDuel, Caesars, BetMGM, bet365, BetRivers).
 *
 *   node scripts/mlb/build-past-seasons.mjs <dir with sbr_mlb.csv and odds_flat.csv>
 *
 * Row: [id, iso, away, home, awayScore, homeScore, homeRunLine, total, mlHome, mlAway, post(0|1)]
 */
import { readFileSync, writeFileSync } from "node:fs";

const dir = process.argv[2] ?? "/home/claude/mlbdata";
const FIRST = 2010;
const LAST = 2025;
const FLAT_FROM = 2022; // SBR stops carrying lines after 2021
const ABBR = { AZ: "ARI", OAK: "ATH", WAS: "WSH" };
const BOOKS = ["draftkings", "fanduel", "caesars", "betmgm", "bet365", "bet_rivers_ny"];

function csv(path) {
  const [head, ...lines] = readFileSync(path, "utf8").trim().split(/\r?\n/);
  const cols = head.split(",");
  return lines.map((l) => {
    const v = l.split(",");
    return Object.fromEntries(cols.map((c, i) => [c, v[i] ?? ""]));
  });
}
const num = (s) => (s === "" || s == null ? null : Number(s));

// closing lines from the six-book file: (date|home|away) → list (doubleheaders in order) of {spread,total,mlH,mlA}
const flat = new Map();
for (const r of csv(`${dir}/odds_flat.csv`)) {
  const home = ABBR[r.home] ?? r.home;
  const away = ABBR[r.away] ?? r.away;
  const key = `${r.date}|${home}|${away}`;
  const byBook = flat.get(key) ?? new Map();
  flat.set(key, byBook);
  const games = byBook.get(r.sportsbook) ?? [];
  byBook.set(r.sportsbook, games);
  // a book's rows for one game come as one row per market; a second moneyline row means game 2
  let g = games.find((x) => x[r.market] === undefined);
  if (!g) games.push((g = {}));
  g[r.market] = r;
}
function flatLines(date, home, away, n) {
  const byBook = flat.get(`${date}|${home}|${away}`);
  if (!byBook) return null;
  const pick = (market, get) => {
    for (const b of BOOKS) {
      const v = get(byBook.get(b)?.[n]?.[market]);
      if (v != null && !Number.isNaN(v)) return v;
    }
    return null;
  };
  return {
    spread: pick("pointspread", (r) => num(r?.closing_home_spread)),
    total: pick("totals", (r) => num(r?.closing_total)),
    mlH: pick("moneyline", (r) => num(r?.closing_home_odds)),
    mlA: pick("moneyline", (r) => num(r?.closing_away_odds)),
  };
}

const games = new Map(); // game_id → { home row, away row }
for (const r of csv(`${dir}/sbr_mlb.csv`)) {
  const y = Number(r.season);
  if (y < FIRST || y > LAST) continue;
  const g = games.get(r.game_id) ?? {};
  // neutral site (Puerto Rico, London, Mexico City…): the first team listed stands in as home
  const side = r.home_away === "N" ? (g.H ? "A" : "H") : r.home_away;
  g[side] = r;
  games.set(r.game_id, g);
}

const out = {};
const seen = new Map(); // date|home|away → games so far (doubleheaders)
const sorted = [...games.entries()].sort(([a, x], [b, y]) =>
  x.H.date === y.H.date ? (a < b ? -1 : 1) : x.H.date < y.H.date ? -1 : 1,
);
for (const [id, { H, A }] of sorted) {
  if (!H || !A) continue;
  const y = Number(H.season);
  const key = `${H.date}|${H.team}|${A.team}`;
  const n = seen.get(key) ?? 0;
  seen.set(key, n + 1);
  let spread = num(H.line);
  let total = num(H.total_line);
  let mlH = num(H.moneyline);
  let mlA = num(A.moneyline);
  if (y >= FLAT_FROM) {
    const f = flatLines(H.date, H.team, A.team, n);
    spread = f?.spread ?? null;
    total = f?.total ?? null;
    mlH = f?.mlH ?? null;
    mlA = f?.mlA ?? null;
  }
  (out[y] ??= []).push([
    `sbr-${id}`,
    `${H.date}T17:00:00Z`,
    A.team,
    H.team,
    Number(H.score_against),
    Number(H.score_for),
    spread,
    total,
    mlH,
    mlA,
    H.game_type === "playoff" ? 1 : 0,
  ]);
}

for (const [y, rows] of Object.entries(out)) {
  writeFileSync(`src/data/mlb/seasons/${y}.json`, JSON.stringify(rows));
  const has = (i) => rows.filter((r) => r[i] != null).length;
  console.log(y, rows.length, "games · run line", has(6), "· total", has(7), "· moneyline", has(8));
}
