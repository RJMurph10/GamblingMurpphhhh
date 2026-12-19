#!/usr/bin/env node
/**
 * Past NBA seasons for the team pages' season picker: every game with its final score and the closing
 * spread and total, from the nba-lines exports on the props-history branch (nba-lines.yml).
 *
 *   node scripts/nba/build-past-seasons.mjs 2022-23 2023-24 2024-25 2025-26
 *
 * Writes src/data/nba/seasons/<season>.json: rows of
 *   [ESPN game id, tip-off ISO, away abbr, home abbr, away score, home score,
 *    home spread (negative = home favored), total, season type (2 regular, 3 playoffs, 5 play-in), note]
 */
import { writeFile } from "node:fs/promises";

const RAW = "https://raw.githubusercontent.com/RJMurph10/GamblingMurpphhhh/props-history/nba-lines";
// the 30 teams (All-Star and exhibition sides are left out)
const TEAMS = new Set(
  "ATL BOS BKN CHA CHI CLE DAL DEN DET GS HOU IND LAC LAL MEM MIA MIL MIN NO NY OKC ORL PHI PHX POR SAC SA TOR UTAH WSH".split(
    " ",
  ),
);

async function main() {
  for (const season of process.argv.slice(2)) {
    const res = await fetch(`${RAW}/nba-lines-${season}.json`);
    if (!res.ok) throw new Error(`${season}: ${res.status}`);
    const rows = (await res.json())
      .filter((r) => r.hs != null && r.as != null && TEAMS.has(r.home) && TEAMS.has(r.away))
      .map((r) => [
        String(r.id),
        r.date,
        r.away,
        r.home,
        r.as,
        r.hs,
        r.close?.[0] ?? null,
        r.close?.[1] ?? null,
        r.type,
        r.note ?? null,
        // closing moneylines (home, away), for the team pages' units
        r.close?.[2] ?? null,
        r.close?.[3] ?? null,
      ])
      .sort((a, b) => a[1].localeCompare(b[1]));
    await writeFile(
      `src/data/nba/seasons/${season}.json`,
      `[\n${rows.map((r) => JSON.stringify(r)).join(",\n")}\n]\n`,
    );
    console.log(
      `${season}: ${rows.length} games, ${rows.filter((r) => r[6] != null).length} with spreads`,
    );
  }
}

if (import.meta.url === `file://${process.argv[1]}`) main();
