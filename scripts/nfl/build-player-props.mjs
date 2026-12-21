#!/usr/bin/env node
/**
 * Each NFL skill player's prop record for a season (owner, Dec 21: "were they profitable in their props",
 * like the team pages' moneyline / spread / total): every saved prop line with its result, betting 1 unit
 * on the over and on the under at the saved prices (−110 when a price wasn't saved), market by market,
 * plus touchdown bets from the TD history (first TD, last TD, 2+ TDs at their prices; anytime TD as a hit
 * rate — no anytime prices are saved).
 *
 *   node scripts/nfl/build-player-props.mjs --dir <props-site root> --season 2026 [--season 2025 …]
 *   → <dir>/nfl/player-props/<season>.json
 *     { season, updated, players: { "<name key>": { name, team, m: { market: [overW, overL, push,
 *       overUnits, underUnits, avgLine] }, td?: { games, any, first: [hits, bets, units], last: [...],
 *       two: [...] } } } }
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const args = process.argv.slice(2);
const dir = args[args.indexOf("--dir") + 1];
const seasons = args.flatMap((a, i) => (a === "--season" ? [args[i + 1]] : []));

/** Passing, rushing and receiving markets only (no defense or kicking). */
export const SKILL = new Set([
  "Pass yds",
  "Pass att",
  "Completions",
  "Pass TDs",
  "Interceptions",
  "Pass+Rush yds",
  "Rush yds",
  "Carries",
  "Longest rush",
  "Rec yds",
  "Receptions",
  "Longest rec",
  "Rush+Rec yds",
]);

/** The name key the site matches on: lower case, letters and spaces, no suffix. */
export const nameKey = (n) =>
  String(n)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\b(jr|sr|ii|iii|iv|v)\b\.?/g, "")
    .replace(/[^a-z ]/g, "")
    .replace(/\s+/g, " ")
    .trim();

const win = (price) => {
  const p = price == null || Math.abs(price) < 100 ? -110 : price;
  return p < 0 ? 100 / -p : p / 100;
};

function build(season) {
  const index = JSON.parse(readFileSync(join(dir, "nfl/index.json"), "utf8"));
  const days = index.seasons?.[season] ?? [];
  const players = {};
  const get = (name, team) => {
    const k = nameKey(name);
    players[k] ??= { name, team, m: {} };
    if (team) players[k].team = team;
    return players[k];
  };
  for (const day of days) {
    const f = join(dir, "nfl", season, `${day}.json`);
    if (!existsSync(f)) continue;
    for (const g of JSON.parse(readFileSync(f, "utf8"))) {
      for (const [name, team, market, line, over, under, actual, dnp] of g.props ?? []) {
        if (!SKILL.has(market) || actual == null || dnp === 1 || line == null) continue;
        const p = get(name, team);
        const r = (p.m[market] ??= [0, 0, 0, 0, 0, 0]);
        r[5] += line;
        if (actual > line) {
          r[0] += 1;
          r[3] += win(over);
          r[4] -= 1;
        } else if (actual < line) {
          r[1] += 1;
          r[3] -= 1;
          r[4] += win(under);
        } else r[2] += 1;
      }
    }
  }
  // touchdowns (the TD history files: first / last / 2+ prices and each player's TDs that game)
  const tdFile = join(dir, "nfl/td-history", `${season}.json`);
  if (existsSync(tdFile)) {
    for (const g of JSON.parse(readFileSync(tdFile, "utf8"))) {
      for (const x of g.props ?? []) {
        const p = players[nameKey(x.n)];
        if (!p) continue; // skill players with yardage props only
        const td = (p.td ??= {
          games: 0,
          any: 0,
          first: [0, 0, 0],
          last: [0, 0, 0],
          two: [0, 0, 0],
        });
        td.games += 1;
        if ((x.tds ?? 0) > 0) td.any += 1;
        const bet = (slot, price, hit) => {
          if (price == null || hit == null) return;
          td[slot][1] += 1;
          if (hit) {
            td[slot][0] += 1;
            td[slot][2] += price / 100 > 0 ? price / 100 : 100 / -price;
          } else td[slot][2] -= 1;
        };
        bet("first", x.first, x.firstHit);
        bet("last", x.last, x.lastHit);
        bet("two", x.two, x.tds == null ? null : x.tds >= 2);
      }
    }
  }
  const round = (v) => Math.round(v * 100) / 100;
  for (const p of Object.values(players)) {
    for (const r of Object.values(p.m)) {
      const n = r[0] + r[1] + r[2];
      r[3] = round(r[3]);
      r[4] = round(r[4]);
      r[5] = n ? round(r[5] / n) : 0;
    }
    if (p.td) for (const s of ["first", "last", "two"]) p.td[s][2] = round(p.td[s][2]);
  }
  const out = join(dir, "nfl/player-props");
  mkdirSync(out, { recursive: true });
  writeFileSync(
    join(out, `${season}.json`),
    JSON.stringify({ season, updated: new Date().toISOString(), players }),
  );
  console.log(`${season}: ${Object.keys(players).length} players`);
}

if (dir) for (const s of seasons) build(s);
