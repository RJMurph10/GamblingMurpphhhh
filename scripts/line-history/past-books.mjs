#!/usr/bin/env node
/**
 * Which sportsbooks had the best price on each number before a game started, for picks on games that are over: from
 * the every-book lines saved per game (props-site markets/<league>/games, save-market-games.mjs). No odds requests.
 *   <site>/best-lines/past-<league>.json  { at, games: [[home, away, commence, { t, s, m }]] }
 *     t: { "148.5": [over price, books, under price, books] }   totals
 *     s: { "-3.5": [home price, books, away price, books] }     spreads, by the home team's number
 *     m: [home price, books, away price, books]                 moneyline
 *   The last lines before the start count; a number only the first pull had keeps that pull's prices.
 *
 *   node scripts/line-history/past-books.mjs --site site-repo
 */
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { offer } from "./best-books.mjs";

export const LEAGUES = ["nfl", "cfb", "nba", "cbb", "wcbb", "nhl"];
/** The big US books the site bets at (src/lib/shared/best-lines.ts MAJOR_BOOKS), by the name it shows. */
const NAMES = {
  draftkings: "DraftKings",
  fanduel: "FanDuel",
  betmgm: "BetMGM",
  caesars: "Caesars",
  williamhill: "Caesars",
  espnbet: "theScore Bet",
  thescorebet: "theScore Bet",
  fanatics: "Fanatics",
  hardrockbet: "Hard Rock",
  bet365: "bet365",
};

/** One pull's best price on each side of each number, with every book that had it. */
function pricesOf(books) {
  const out = { t: new Map(), s: new Map(), m: new Map() };
  for (const b of books ?? []) {
    const name = NAMES[b.key];
    if (!name) continue;
    for (const [kind, line, first, second] of [
      ["t", ...(b.total ?? [])],
      ["s", ...(b.spread ?? [])],
      ["m", ...(b.ml ? [0, ...b.ml] : [])],
    ]) {
      if (line == null) continue;
      const row = out[kind].get(line) ?? ["", "", line, null, null, null, null];
      offer(row, 3, first, name);
      offer(row, 5, second, name);
      if (row[3] != null || row[5] != null) out[kind].set(line, row);
    }
  }
  return out;
}

/** A saved game → its row for the file, or null when no big book had a line. */
export function pastRow(g) {
  const close = pricesOf(g.books);
  const open = pricesOf(g.open?.books);
  const of = (kind) => {
    const rows = new Map([...open[kind], ...close[kind]]);
    return Object.fromEntries(
      [...rows].map(([line, r]) => [line, [r[3], r.ties?.[3] ?? [], r[5], r.ties?.[5] ?? []]]),
    );
  };
  const [t, s, m] = [of("t"), of("s"), of("m")[0]];
  return m || Object.keys(t).length || Object.keys(s).length
    ? [g.home, g.away, g.commence, { t, s, ...(m ? { m } : {}) }]
    : null;
}

async function main() {
  const i = process.argv.indexOf("--site");
  const site = i >= 0 ? process.argv[i + 1] : "site-repo";
  await mkdir(join(site, "best-lines"), { recursive: true });
  for (const league of LEAGUES) {
    const dir = join(site, "markets", league, "games");
    const files = (await readdir(dir).catch(() => [])).filter((f) => f.endsWith(".json")).sort();
    const games = [];
    for (const f of files) {
      const g = await readFile(join(dir, f), "utf8").then(JSON.parse, () => null);
      const row = g && Date.parse(g.commence) < Date.now() ? pastRow(g) : null;
      if (row) games.push(row);
    }
    if (!games.length) continue;
    await writeFile(
      join(site, "best-lines", `past-${league}.json`),
      JSON.stringify({ at: new Date().toISOString(), games }),
    );
    console.log(`${league}: ${games.length} past games with every book's lines`);
  }
}

if (process.argv[1]?.endsWith("past-books.mjs"))
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
