#!/usr/bin/env node
/**
 * Which player props a league has for part of a game (innings, quarters, halves). Reads a few of the next day's games
 * from SportsGameOdds and saves every such price, with a list of what exists: bet types, players, books, and how many
 * have a price on both sides (what a test needs).
 *   <out>/<YYYY-MM-DD>.json  { at, league, found: { "<period> <stat> <bet>": { games, players, both, books } },
 *                              games: [{ home, away, commence, rows: [[player, period, stat, bet, side, line, { book: price }]] }] }
 * One game is one event of the month's 2,500, so it stops at --games (3), waits 6 days between checks, and makes at most
 * --checks (3) a season. The full-game markets come in the same events, so nothing else is asked for.
 *
 *   SPORTSGAMEODDS_API_KEY=... node scripts/line-history/sgo-part-props.mjs --league MLB --out site/probes/part-props/mlb
 */
import { mkdir, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const num = (v) => (v == null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));

/** Every pregame player price for part of a game in one event. */
export function partPropsOf(e) {
  const rows = [];
  for (const m of Object.values(e.odds ?? {})) {
    if (!m.playerID || !m.periodID || m.periodID === "game" || m.periodID === "reg" || m.started)
      continue;
    const p = e.players?.[m.playerID];
    const name = p?.name ?? [p?.firstName, p?.lastName].filter(Boolean).join(" ");
    const books = {};
    let line = null;
    for (const [book, b] of Object.entries(m.byBookmaker ?? {})) {
      const price = b && b.available !== false ? num(b.odds) : null;
      if (price == null) continue;
      line ??= num(b.overUnder);
      books[book] = price;
    }
    if (Object.keys(books).length)
      rows.push([name || m.playerID, m.periodID, m.statID, m.betTypeID, m.sideID, line, books]);
  }
  return rows;
}

/** What exists, by period, stat and bet type. */
export function foundIn(games) {
  const out = {};
  for (const [i, g] of games.entries())
    for (const [player, period, stat, bet, side, , books] of g.rows) {
      const k = `${period} ${stat} ${bet}`;
      const f = (out[k] ??= { games: new Set(), sides: new Map(), books: new Set() });
      f.games.add(i);
      const id = `${i}|${player}`;
      for (const b of Object.keys(books)) {
        f.books.add(b);
        const s = f.sides.get(`${id}|${b}`) ?? new Set();
        f.sides.set(`${id}|${b}`, s.add(side));
      }
    }
  return Object.fromEntries(
    Object.entries(out).map(([k, f]) => {
      const who = (ids) => new Set(ids.map((x) => x.split("|").slice(0, 2).join("|"))).size;
      const all = [...f.sides];
      return [
        k,
        {
          games: f.games.size,
          players: who(all.map(([id]) => id)),
          both: who(all.filter(([, s]) => s.size > 1).map(([id]) => id)),
          books: [...f.books].sort(),
        },
      ];
    }),
  );
}

/** Whether to check today: at most `checks` a season, 6 days apart. `days`: the days already saved this season. */
export function due(days, today, checks = 3) {
  if (days.length >= checks) return false;
  const last = [...days].sort().pop();
  return !last || Date.parse(today) - Date.parse(last) >= 6 * 86_400_000;
}

async function main() {
  const args = process.argv.slice(2);
  const opt = (n, d) => {
    const i = args.indexOf(`--${n}`);
    return i >= 0 ? args[i + 1] : d;
  };
  const [league, out] = [opt("league", "MLB"), opt("out", "part-props")];
  const now = new Date().toISOString();
  const days = (await readdir(out).catch(() => []))
    .filter((f) => f.startsWith(now.slice(0, 4)))
    .map((f) => f.slice(0, 10));
  if (!due(days, now.slice(0, 10), Number(opt("checks", "3")))) {
    console.log(`${league}: checked ${days.length} times already, last ${days.sort().pop()}`);
    return;
  }
  const q = new URLSearchParams({
    leagueID: league,
    oddsAvailable: "true",
    startsAfter: now,
    startsBefore: new Date(Date.now() + 30 * 3_600_000).toISOString(),
    limit: opt("games", "3"),
  });
  const res = await fetch(`https://api.sportsgameodds.com/v2/events/?${q}`, {
    headers: { "X-Api-Key": process.env.SPORTSGAMEODDS_API_KEY },
  });
  if (!res.ok) throw new Error(`${res.status}: ${(await res.text()).slice(0, 200)}`);
  const events = (await res.json())?.data ?? [];
  const name = (t) => t?.names?.long ?? t?.names?.medium ?? t?.teamID ?? "";
  const games = events.map((e) => ({
    home: name(e.teams?.home),
    away: name(e.teams?.away),
    commence: e.status?.startsAt,
    props: Object.values(e.odds ?? {}).filter((m) => m.playerID).length,
    rows: partPropsOf(e),
  }));
  // no games, or no player props of any kind yet: too early to say, so it doesn't count as a check
  if (!games.some((g) => g.props)) {
    console.log(`${league}: ${games.length} games, no player props posted yet`);
    return;
  }
  const found = foundIn(games);
  await mkdir(out, { recursive: true });
  await writeFile(
    join(out, `${now.slice(0, 10)}.json`),
    JSON.stringify({ at: now, league, found, games }),
  );
  console.log(
    `${league}: ${games.length} games, ${Object.keys(found).length} kinds of part-of-game props`,
  );
  for (const [k, f] of Object.entries(found))
    console.log(`  ${k}: ${f.players} players, ${f.both} priced both sides, ${f.books.join(", ")}`);
}

if (import.meta.url === `file://${process.argv[1]}`)
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
