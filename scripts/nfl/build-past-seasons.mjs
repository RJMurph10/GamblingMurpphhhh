#!/usr/bin/env node
/**
 * Past NFL seasons for the team pages' season picker: every game with its final score and the closing
 * spread and total, from nflverse (github.com/nflverse/nfldata data/games.csv).
 *
 *   node scripts/nfl/build-past-seasons.mjs [first=2016] [last=2025] [games.csv path or URL]
 *
 * Writes src/data/nfl/seasons/<season>.json: rows of
 *   [ESPN game id, week, kickoff ISO, away team id, home team id, away score, home score, overtime 0/1,
 *    home spread (negative = home favored), total, game type (REG / WC / DIV / CON / SB), stadium,
 *    closing prices: [home ML, away ML, home spread price, away spread price, over, under] or null]
 */
import { readFile, writeFile } from "node:fs/promises";

const URL_DEFAULT = "https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv";
// nflverse abbreviations → the site's team ids (old cities fold into today's teams)
const TEAM = {
  BUF: "bills",
  MIA: "dolphins",
  NE: "patriots",
  NYJ: "jets",
  BAL: "ravens",
  CIN: "bengals",
  CLE: "browns",
  PIT: "steelers",
  HOU: "texans",
  IND: "colts",
  JAX: "jaguars",
  TEN: "titans",
  DEN: "broncos",
  KC: "chiefs",
  LV: "raiders",
  OAK: "raiders",
  LAC: "chargers",
  SD: "chargers",
  DAL: "cowboys",
  NYG: "giants",
  PHI: "eagles",
  WAS: "commanders",
  CHI: "bears",
  DET: "lions",
  GB: "packers",
  MIN: "vikings",
  ATL: "falcons",
  CAR: "panthers",
  NO: "saints",
  TB: "buccaneers",
  ARI: "cardinals",
  LA: "rams",
  STL: "rams",
  SF: "49ers",
  SEA: "seahawks",
};

/** Split one CSV line (nflverse quotes fields with commas). */
function cells(line) {
  const out = [];
  let cur = "";
  let q = false;
  for (const ch of line) {
    if (ch === '"') q = !q;
    else if (ch === "," && !q) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out;
}

/** "2025-09-07" + "13:00" Eastern → ISO in UTC. */
export function easternIso(day, time) {
  const [h, m] = (time || "13:00").split(":").map(Number);
  const guess = new Date(`${day}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00Z`);
  // New York's offset that day: the hour New York shows for the guess minus the guess's UTC hour
  const ny = new Date(guess.toLocaleString("en-US", { timeZone: "America/New_York" }));
  const utc = new Date(guess.toLocaleString("en-US", { timeZone: "UTC" }));
  return new Date(guess.getTime() + (utc - ny)).toISOString().replace(":00.000Z", "Z");
}

async function main() {
  const [first = "2016", last = "2025", src = URL_DEFAULT] = process.argv.slice(2);
  const text = /^https?:/.test(src) ? await (await fetch(src)).text() : await readFile(src, "utf8");
  const [head, ...lines] = text.trim().split(/\r?\n/);
  const col = Object.fromEntries(cells(head).map((c, i) => [c, i]));
  const bySeason = new Map();
  for (const line of lines) {
    const c = cells(line);
    const season = Number(c[col.season]);
    if (season < Number(first) || season > Number(last)) continue;
    if (c[col.home_score] === "" || c[col.away_score] === "") continue;
    const away = TEAM[c[col.away_team]];
    const home = TEAM[c[col.home_team]];
    if (!away || !home) throw new Error(`unknown team in ${c[col.game_id]}`);
    const num = (k) => (c[col[k]] === "" ? null : Number(c[col[k]]));
    // nflverse spread_line is how many points the home team is favored by
    const sl = num("spread_line");
    const row = [
      c[col.espn] || c[col.game_id],
      Number(c[col.week]),
      easternIso(c[col.gameday], c[col.gametime]),
      away,
      home,
      Number(c[col.away_score]),
      Number(c[col.home_score]),
      c[col.overtime] === "1" ? 1 : 0,
      sl == null ? null : sl === 0 ? 0 : -sl,
      num("total_line"),
      c[col.game_type],
      c[col.stadium] || "",
      // closing prices, for the team pages' units (null when nflverse has none)
      ((p) => (p.some((v) => v != null) ? p : null))([
        num("home_moneyline"),
        num("away_moneyline"),
        num("home_spread_odds"),
        num("away_spread_odds"),
        num("over_odds"),
        num("under_odds"),
      ]),
    ];
    if (!bySeason.has(season)) bySeason.set(season, []);
    bySeason.get(season).push(row);
  }
  for (const [season, rows] of [...bySeason].sort((a, b) => a[0] - b[0])) {
    rows.sort((a, b) => a[2].localeCompare(b[2]));
    await writeFile(
      `src/data/nfl/seasons/${season}.json`,
      `[\n${rows.map((r) => JSON.stringify(r)).join(",\n")}\n]\n`,
    );
    console.log(
      `${season}: ${rows.length} games, ${rows.filter((r) => r[8] != null).length} with lines`,
    );
  }
}

if (import.meta.url === `file://${process.argv[1]}`) main();
