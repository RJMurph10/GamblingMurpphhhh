#!/usr/bin/env node
/**
 * Past college football seasons for the team pages' season picker, from the research data
 * (research/football/data/football.csv: FBS games with ESPN ids, scores, closing spread / total and
 * moneylines). One file per season in src/data/cfb/seasons/<year>.json.
 *
 *   node scripts/cfb/build-past-seasons.mjs
 *
 * Row: [espnGameId, week, kickoffIso, awayId, homeId, awayScore, homeScore, neutral (0/1),
 *       homeSpread | null, total | null, [homeML, awayML] | null]
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const CSV = "research/football/data/football.csv";
const OUT = "src/data/cfb/seasons";

const lines = readFileSync(CSV, "utf8").trim().split("\n");
const head = lines[0].split(",");
const col = Object.fromEntries(head.map((h, i) => [h, i]));
const num = (v) => (v === "" || v == null || !Number.isFinite(Number(v)) ? null : Number(v));
const id = (v) => String(Math.round(Number(v)));

const seasons = new Map();
for (const line of lines.slice(1)) {
  const c = line.split(",");
  if (c[col.league] !== "cfb") continue;
  const hs = num(c[col.home_pts]);
  const as = num(c[col.away_pts]);
  if (hs == null || as == null || !c[col.home_id] || !c[col.away_id]) continue;
  const season = Number(c[col.season]);
  const iso = new Date(c[col.kickoff].replace(" ", "T")).toISOString().replace(":00.000Z", "Z");
  const mlH = num(c[col.ml_home]);
  const mlA = num(c[col.ml_away]);
  const row = [
    String(c[col.game_id]),
    Number(c[col.week]),
    iso,
    id(c[col.away_id]),
    id(c[col.home_id]),
    as,
    hs,
    c[col.neutral] === "True" ? 1 : 0,
    num(c[col.spread_close]),
    num(c[col.total_close]),
    mlH != null && mlA != null ? [Math.round(mlH), Math.round(mlA)] : null,
  ];
  if (!seasons.has(season)) seasons.set(season, []);
  seasons.get(season).push(row);
}

mkdirSync(OUT, { recursive: true });
for (const [season, rows] of [...seasons].sort((a, b) => a[0] - b[0])) {
  rows.sort((a, b) => a[2].localeCompare(b[2]));
  writeFileSync(`${OUT}/${season}.json`, JSON.stringify(rows));
  console.log(season, rows.length);
}
