#!/usr/bin/env node
/**
 * Game lines from SportsGameOdds (free plan: 8 leagues, 2,500 events a month) for the next ~30 hours of one
 * league, every listed book. Saved in the shared extra-lines snapshot format (scripts/cbb/extra-lines.mjs):
 *   <out>/<YYYY-MM-DDTHH>.json  { at, source: "sgo", league, games: [{ home, away, commence, books: [...] }] }
 * Uses its share of the month only (sgo-budget.mjs), or stops while --keep events are left.
 *
 *   SPORTSGAMEODDS_API_KEY=... node scripts/line-history/sgo-games.mjs --league NCAAB --out pull/sgo/cbb \
 *     [--props pull/sgo-props/cbb]   (also save the player props in those events, at no extra cost)
 */
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { roomFor } from "./sgo-budget.mjs";
import { altGameOf, saveAltLadders } from "./sgo-alts.mjs";
import { fullLineOf, marketsOf } from "./sgo-markets.mjs";

const args = process.argv.slice(2);
const opt = (n, d) => {
  const i = args.indexOf(`--${n}`);
  return i >= 0 ? args[i + 1] : d;
};
const LEAGUE = opt("league", "NCAAB");
const OUT = opt("out", "pull/sgo/cbb");
const HOURS = Number(opt("hours", "30"));
const KEEP = opt("keep", ""); // events to leave; by default this league's share (sgo-budget.mjs)
// also save every posted player prop from the same events (costs nothing extra: one game = one event)
const PROPS_OUT = opt("props", "");
// alternate spreads / totals from the same events (costs nothing extra): saved under this folder
const ALTS_OUT = opt("alts", "");
// halves, quarters, team totals and other game markets (same events, no extra cost): one snapshot
// file in save-market-games.mjs's "more markets" shape, for the Markets tab's All lines
const MARKETS_OUT = opt("markets", "");
/** Books whose player props are kept (SportsGameOdds bookmaker ids). */
export const PROP_BOOKS = ["draftkings", "fanduel", "betmgm", "caesars"];
/** Few sportsbooks post an under on a college player, so that pull keeps every big one (same events, no extra cost). */
export const COLLEGE_BOOKS = [...PROP_BOOKS, "espnbet", "fanatics", "hardrockbet", "bet365"];
const KEY = process.env.SPORTSGAMEODDS_API_KEY;
const BASE = "https://api.sportsgameodds.com/v2";

async function get(path) {
  const res = await fetch(`${BASE}${path}`, { headers: { "X-Api-Key": KEY } });
  if (!res.ok) throw new Error(`${res.status} ${path}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

/** This month's events used and allowed, from /account/usage (null when the response doesn't say). */
async function monthUsage() {
  const u = (await get("/account/usage/"))?.data ?? {};
  const limits = u.rateLimits ?? {};
  const month = Object.entries(limits).find(([k]) => /month/i.test(k))?.[1];
  const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : null);
  return month ? { used: num(month["current-entities"]), max: num(month["max-entities"]) } : null;
}

const num = (v) => (v == null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));

/** Every listed book's main spread / total / moneyline for one SportsGameOdds event. */
export function booksOf(e) {
  const o = e.odds ?? {};
  const by = (k) => o[k]?.byBookmaker ?? {};
  const keys = new Set([
    ...Object.keys(by("points-home-game-sp-home")),
    ...Object.keys(by("points-all-game-ou-over")),
    ...Object.keys(by("points-home-game-ml-home")),
  ]);
  const books = [];
  for (const k of keys) {
    const sh = by("points-home-game-sp-home")[k];
    const sa = by("points-away-game-sp-away")[k];
    const ov = by("points-all-game-ou-over")[k];
    const un = by("points-all-game-ou-under")[k];
    const mh = by("points-home-game-ml-home")[k];
    const ma = by("points-away-game-ml-away")[k];
    const live = (x) => x && x.available !== false;
    books.push({
      key: k,
      spread:
        live(sh) && num(sh.spread) != null ? [num(sh.spread), num(sh.odds), num(sa?.odds)] : null,
      total:
        live(ov) && num(ov.overUnder) != null
          ? [num(ov.overUnder), num(ov.odds), num(un?.odds)]
          : null,
      ml: live(mh) || live(ma) ? [num(mh?.odds), num(ma?.odds)] : null,
    });
  }
  // the consensus line when no single book is listed
  if (!books.some((b) => b.spread || b.total)) {
    const sp = num(o["points-home-game-sp-home"]?.bookSpread);
    const tot = num(o["points-all-game-ou-over"]?.bookOverUnder);
    if (sp != null || tot != null)
      books.push({
        key: "consensus",
        spread: sp != null ? [sp, null, null] : null,
        total: tot != null ? [tot, null, null] : null,
        ml: null,
      });
  }
  return books;
}

/**
 * Every player over/under posted for the full game in one SportsGameOdds event, per book:
 * [[player, team, statID, line, over, under, book]]. statID is SportsGameOdds' own ("points",
 * "rebounds", "assists", "threePointersMade", "points+rebounds+assists", ...).
 */
export function playerPropsOf(e, books = PROP_BOOKS) {
  const rows = new Map();
  for (const m of Object.values(e.odds ?? {})) {
    if (!m?.playerID || m.periodID !== "game" || m.betTypeID !== "ou" || m.started) continue;
    if (m.sideID !== "over" && m.sideID !== "under") continue;
    const p = e.players?.[m.playerID];
    const name = p?.name ?? [p?.firstName, p?.lastName].filter(Boolean).join(" ");
    if (!name) continue;
    const team =
      p?.teamID && p.teamID === e.teams?.home?.teamID
        ? "home"
        : p?.teamID === e.teams?.away?.teamID
          ? "away"
          : "";
    for (const book of books) {
      const b = m.byBookmaker?.[book];
      if (!b || b.available === false) continue;
      const line = num(b.overUnder);
      const price = num(b.odds);
      if (line == null || price == null) continue;
      const k = `${m.playerID}|${m.statID}|${book}|${line}`;
      const row = rows.get(k) ?? [name, team, m.statID, line, null, null, book];
      if (m.sideID === "over") row[4] = price;
      else row[5] = price;
      rows.set(k, row);
    }
  }
  return [...rows.values()];
}

async function main() {
  if (!KEY) {
    console.log("SPORTSGAMEODDS_API_KEY is not set; nothing to do.");
    return;
  }
  const usage = await monthUsage().catch(() => null);
  const now = Date.now();
  const left = usage?.used != null && usage?.max != null ? usage.max - usage.used : null;
  let room =
    KEEP !== ""
      ? (left ?? Infinity) - Number(KEEP)
      : roomFor(LEAGUE === "NBA" ? "nba" : "college", left, now);
  if (room <= 0) {
    console.log(`${left} events left this month, none for ${LEAGUE}; skipping`);
    return;
  }
  const games = [];
  const propGames = [];
  const altGames = [];
  const markets = [];
  let cursor = "";
  for (let page = 0; page < 10 && room > 0; page += 1) {
    const q = new URLSearchParams({
      leagueID: LEAGUE,
      oddsAvailable: "true",
      startsAfter: new Date(now).toISOString(),
      startsBefore: new Date(now + HOURS * 3_600_000).toISOString(),
      limit: String(Math.min(100, room)),
    });
    if (ALTS_OUT) q.set("includeAltLines", "true");
    if (cursor) q.set("cursor", cursor);
    const r = await get(`/events/?${q}`);
    for (const e of r?.data ?? []) {
      const name = (t) => t?.names?.long ?? t?.names?.medium ?? t?.teamID ?? "";
      const books = booksOf(e);
      if (books.length)
        games.push({
          home: name(e.teams?.home),
          away: name(e.teams?.away),
          commence: e.status?.startsAt,
          books,
        });
      if (ALTS_OUT) altGames.push(altGameOf(e));
      const mk = MARKETS_OUT ? marketsOf(e) : [];
      if (mk.length)
        markets.push({
          home: name(e.teams?.home),
          away: name(e.teams?.away),
          commence: e.status?.startsAt,
          full: fullLineOf(books),
          mk,
        });
      const props = PROPS_OUT
        ? playerPropsOf(e, LEAGUE === "NCAAB" ? COLLEGE_BOOKS : PROP_BOOKS)
        : [];
      if (props.length)
        propGames.push({
          id: e.eventID,
          home: name(e.teams?.home),
          away: name(e.teams?.away),
          commence: e.status?.startsAt,
          props,
        });
    }
    room -= r?.data?.length ?? 0;
    cursor = r?.nextCursor ?? "";
    if (!cursor) break;
  }
  const at = new Date().toISOString();
  await mkdir(OUT, { recursive: true });
  await writeFile(
    join(OUT, `${at.slice(0, 13)}.json`),
    JSON.stringify({ at, source: "sgo", league: LEAGUE, usage, games }),
  );
  console.log(
    `${LEAGUE}: ${games.length} games with lines; month usage before: ${usage ? `${usage.used}/${usage.max}` : "?"}`,
  );
  if (ALTS_OUT)
    console.log(
      `${LEAGUE}: ${await saveAltLadders(ALTS_OUT, LEAGUE, at, altGames)} games with alt ladders`,
    );
  if (MARKETS_OUT) {
    await mkdir(join(MARKETS_OUT, ".."), { recursive: true });
    await writeFile(
      MARKETS_OUT,
      JSON.stringify({ at, source: "sgo", league: LEAGUE, games: markets }),
    );
    console.log(`${LEAGUE}: ${markets.length} games with halves / team totals / other markets`);
  }
  if (PROPS_OUT && propGames.length) {
    // { at, source, league, games: [{ id, home, away, commence, props: [[player, team, statID, line, over, under, book]] }] }
    await mkdir(PROPS_OUT, { recursive: true });
    await writeFile(
      join(PROPS_OUT, `${at.slice(0, 13)}.json`),
      JSON.stringify({ at, source: "sgo", league: LEAGUE, games: propGames }),
    );
  }
  if (PROPS_OUT)
    console.log(
      `${LEAGUE}: ${propGames.length} games with player props (${propGames.reduce((n, g) => n + g.props.length, 0)} prop lines)`,
    );
}

if (import.meta.url === `file://${process.argv[1]}`)
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
