#!/usr/bin/env node
/**
 * NBA prop edge finder: one book's line vs the other books' consensus (research/props/nba_consensus.py on the
 * mls-research branch; project doc props-research.md).
 *
 * For each player prop (points, rebounds, assists, threes) every book's main line and no-vig over chance
 * become an implied mean: mean = line + z(no-vig over) × sd, sd = k × √line. The consensus is the other books'
 * average implied mean (3+ books on the prop). A US book whose line or price is off the consensus by enough
 * expected value (EV, at that book's own price) is flagged, one flag per prop (best book), at first sighting:
 *   tier "10": EV 10%+   bet, 1 unit   (2023-24 closing lines, bet only at DraftKings / MGM / Caesars /
 *                                       ESPN BET: 562 bets, 59.3%, +14.2%)
 *   tier "6":  EV 6–10%  tracked only  (−0.6% at those books; +7.4% when SugarHouse / PointsBet counted)
 *   tier "4":  EV 4–6%   tracked only  (+1.0%)
 *
 * Each run: pulls today's NBA props from SportsGameOdds (every book, one request per game; skips when the
 * month's allowance is nearly used), grades earlier flags from ESPN box scores, and writes
 * <out>/nba/edges-<season>.json (flags with results, record per tier).
 *
 *   SPORTSGAMEODDS_API_KEY=... node scripts/props/nba-edges.mjs --out site [--hours 16] [--no-pull] [--keep 300]
 *     [--site props-site clone] [--picks-only] [--lines-out pull] [--alts alts/nba]
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { offer, saved } from "../line-history/best-books.mjs";
import { altGameOf, saveAltLadders } from "../line-history/sgo-alts.mjs";
import { picksRoom, roomFor } from "../line-history/sgo-budget.mjs";
import { booksOf, COLLEGE_BOOKS, playerPropsOf } from "../line-history/sgo-games.mjs";
import { sgoTeamId } from "../live/halftime.mjs";
import {
  fullLineOf,
  HOOPS_PERIOD_STATS,
  marketsOf,
  periodPropsOf,
} from "../line-history/sgo-markets.mjs";

const args = process.argv.slice(2);
const opt = (n, d) => {
  const i = args.indexOf(`--${n}`);
  return i >= 0 ? args[i + 1] : d;
};
const OUT = opt("out", "site");
const HOURS = Number(opt("hours", "16"));
const KEEP = opt("keep", ""); // events to leave; by default the NBA's share (sgo-budget.mjs)
// --site <props-site clone> with --picks-only: only the games one of our top NBA player picks is in, to refresh
// their prices. Also what a full pull falls back to when the month's share is used up
const SITE = opt("site", "");
const PICKS_ONLY = args.includes("--picks-only");
// also save the full pull's game lines, player props and alternate lines (the same events, no extra cost)
const LINES_OUT = opt("lines-out", "");
const ALTS_OUT = opt("alts", "");
const PULL = !args.includes("--no-pull");
const KEY = process.env.SPORTSGAMEODDS_API_KEY;
const SGO = "https://api.sportsgameodds.com/v2";
const ESPN = "https://site.api.espn.com/apis/site/v2/sports/basketball/nba";

/** SportsGameOdds stat id → market, with the spread factor k (sd = k × √line) fit on 2023-24. */
export const MARKETS = {
  points: ["PTS", 1.721],
  rebounds: ["REB", 1.171],
  assists: ["AST", 1.146],
  threePointersMade: ["3PT", 1.179],
};
/**
 * The books flags are bet at (the big US books): DraftKings, FanDuel, BetMGM, Caesars, theScore Bet (was
 * ESPN BET), Fanatics, Hard Rock and bet365. Every other listed book (offshore, regional) still counts
 * toward the consensus.
 */
export const BETTABLE = {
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
export const TIERS = [
  ["10", 0.1],
  ["6", 0.06],
  ["4", 0.04],
];

const num = (v) => {
  const n = Number(v);
  return v == null || v === "" || !Number.isFinite(n) ? null : n;
};
export const implied = (o) => (o < 0 ? -o / (-o + 100) : 100 / (o + 100));
export const payout = (o) => (o < 0 ? 100 / -o : o / 100);

// standard normal CDF and its inverse (Acklam)
export function phi(z) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989422804014327 * Math.exp((-z * z) / 2);
  const p =
    d *
    t *
    (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return z >= 0 ? 1 - p : p;
}
export function phiInv(p) {
  const a = [
    -39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716,
    2.506628277459239,
  ];
  const b = [
    -54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972,
    -13.28068155288572,
  ];
  const c = [
    -0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734,
    4.374664141464968, 2.938163982698783,
  ];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const q = Math.min(Math.max(p, 1e-9), 1 - 1e-9);
  if (q < 0.02425) {
    const r = Math.sqrt(-2 * Math.log(q));
    return (
      (((((c[0] * r + c[1]) * r + c[2]) * r + c[3]) * r + c[4]) * r + c[5]) /
      ((((d[0] * r + d[1]) * r + d[2]) * r + d[3]) * r + 1)
    );
  }
  if (q > 1 - 0.02425) return -phiInv(1 - q);
  const r = q - 0.5;
  const s = r * r;
  return (
    ((((((a[0] * s + a[1]) * s + a[2]) * s + a[3]) * s + a[4]) * s + a[5]) * r) /
    (((((b[0] * s + b[1]) * s + b[2]) * s + b[3]) * s + b[4]) * s + 1)
  );
}

/**
 * Every book's main line for each player prop in one SportsGameOdds event:
 * Map "playerID|market" → { name, team, market, books: Map(book → [line, over, under]) }.
 */
export function propBooks(e) {
  const out = new Map();
  for (const m of Object.values(e.odds ?? {})) {
    const mk = MARKETS[m.statID];
    if (!mk || !m.playerID || m.periodID !== "game" || m.betTypeID !== "ou" || m.started) continue;
    if (m.sideID !== "over" && m.sideID !== "under") continue;
    const p = e.players?.[m.playerID];
    const name = p?.name ?? [p?.firstName, p?.lastName].filter(Boolean).join(" ");
    if (!name) continue;
    const key = `${m.playerID}|${mk[0]}`;
    const team =
      p?.teamID === e.teams?.home?.teamID
        ? "home"
        : p?.teamID === e.teams?.away?.teamID
          ? "away"
          : "";
    const rec = out.get(key) ?? { name, team, market: mk[0], k: mk[1], books: new Map() };
    for (const [book, b] of Object.entries(m.byBookmaker ?? {})) {
      if (!b || b.available === false) continue;
      const line = num(b.overUnder);
      const price = num(b.odds);
      if (line == null || price == null) continue;
      const row = rec.books.get(book) ?? [line, null, null];
      if (row[0] !== line) continue; // over and under must be the same line
      if (m.sideID === "over") row[1] = price;
      else row[2] = price;
      rec.books.set(book, row);
    }
    out.set(key, rec);
  }
  return out;
}

/** SportsGameOdds stat ids → the props board's NBA labels (build-upcoming.mjs). */
export const SITE_LABELS = {
  points: "Points",
  rebounds: "Rebounds",
  assists: "Assists",
  threePointersMade: "3-pointers",
  "points+rebounds+assists": "Pts+Reb+Ast",
  "points+rebounds": "Pts+Reb",
  "points+assists": "Pts+Ast",
  "rebounds+assists": "Reb+Ast",
  steals: "Steals",
  blocks: "Blocks",
  turnovers: "Turnovers",
};

/** SportsGameOdds team names that ESPN spells another way (the prices are matched on ESPN's home name). */
const ESPN_NAME = { "Los Angeles Clippers": "LA Clippers" };
export const espnName = (n) => ESPN_NAME[n] ?? n;

/**
 * The best over and the best under price for every player prop line across the big books (DraftKings,
 * FanDuel, BetMGM, Caesars, theScore Bet, Fanatics, Hard Rock, bet365), in the shape the props board reads
 * (odds-api-prices.mjs): [[player, label, line, best over, its book, best under, its book]].
 */
export function bestPricesOf(e) {
  const best = new Map();
  for (const [name, , stat, line, o, u, book] of playerPropsOf(e, Object.keys(BETTABLE))) {
    const label = SITE_LABELS[stat];
    if (!label) continue;
    const k = `${name}|${label}|${line}`;
    const row = best.get(k) ?? [name, label, line, null, null, null, null];
    offer(row, 3, o, BETTABLE[book]);
    offer(row, 5, u, BETTABLE[book]);
    best.set(k, row);
  }
  return [...best.values()].map(saved);
}

/** The best edge on one prop (or null): book, side, line, price, EV, consensus line, number of books. */
export function bestEdge(rec) {
  const books = [...rec.books].filter(
    ([, r]) => r[1] != null && r[2] != null && Math.abs(implied(r[1]) - implied(r[2])) <= 0.2,
  );
  if (books.length < 3) return null;
  const rows = books.map(([book, [line, o, u]]) => {
    const nv = implied(o) / (implied(o) + implied(u));
    const sd = rec.k * Math.sqrt(Math.max(line, 0.5));
    return { book, line, o, u, sd, mean: line + phiInv(Math.min(Math.max(nv, 0.02), 0.98)) * sd };
  });
  const sumMean = rows.reduce((s, r) => s + r.mean, 0);
  const sumLine = rows.reduce((s, r) => s + r.line, 0);
  let best = null;
  for (const r of rows) {
    if (!BETTABLE[r.book]) continue;
    const cons = (sumMean - r.mean) / (rows.length - 1);
    const pOver = 1 - phi((r.line - cons) / r.sd);
    const evO = pOver * payout(r.o) - (1 - pOver);
    const evU = (1 - pOver) * payout(r.u) - pOver;
    const side = evO >= evU ? "over" : "under";
    const ev = Math.max(evO, evU);
    if (!best || ev > best.ev)
      best = {
        book: r.book,
        side,
        line: r.line,
        price: side === "over" ? r.o : r.u,
        ev,
        chance: side === "over" ? pOver : 1 - pOver,
        consMean: cons,
        consLine: (sumLine - r.line) / (rows.length - 1),
        books: rows.length,
      };
  }
  return best;
}

export const tierOf = (ev) => TIERS.find(([, t]) => ev >= t)?.[0] ?? null;

async function get(url, headers = {}) {
  for (let t = 0; t < 3; t++) {
    try {
      const r = await fetch(url, { headers, signal: AbortSignal.timeout(30_000) });
      if (r.ok) return r.json();
      if (r.status < 500)
        throw new Error(
          `${r.status} ${url.replace(/apiKey=[^&]+/, "")}: ${(await r.text()).slice(0, 160)}`,
        );
    } catch (e) {
      if (t === 2) throw e;
    }
    await new Promise((res) => setTimeout(res, 2000 * (t + 1)));
  }
  return null;
}
const sgo = (path) => get(`${SGO}${path}`, { "X-Api-Key": KEY });

const etDay = (iso) => new Date(new Date(iso).getTime() - 5 * 3_600_000).toISOString().slice(0, 10);
const norm = (s) =>
  String(s ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\b(jr|sr|ii|iii|iv|v)\b/g, "")
    .replace(/[^a-z]/g, "");

/** NBA season label ("2026-27") for a date: October starts a new season. */
const seasonOf = (iso) => {
  const d = new Date(iso);
  const y = d.getUTCFullYear();
  return d.getUTCMonth() >= 8 ? `${y}-${String(y + 1).slice(2)}` : `${y - 1}-${String(y).slice(2)}`;
};

/** Upcoming games with one of the day's top NBA player picks in them, soonest first. */
export function gamesWithPicks(top, board, now, hours = HOURS) {
  const ids = new Set(
    Object.values(top?.days ?? {})
      .flatMap((d) => d.bets ?? [])
      .filter((b) => b.league === "nba" && b.player && !b.result)
      .map((b) => String(b.gameId)),
  );
  return (board ?? [])
    .filter((g) => {
      const t = Date.parse(g.date);
      return ids.has(String(g.id)) && t > now && t < now + hours * 3_600_000;
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}
async function pickGames(now) {
  if (!SITE) return [];
  const read = (p) =>
    readFile(join(SITE, p), "utf8").then(
      (t) => JSON.parse(t),
      () => null,
    );
  const day = new Date(now - 6 * 3_600_000).toISOString();
  return gamesWithPicks(
    await read(`picks/top/${day.slice(0, 4)}.json`),
    await read("nba/upcoming.json"),
    now,
  );
}

/** The pull's game lines and player props in the shape sgo-games.mjs saves (extra-lines/sgo and sgo-props). */
async function saveLines(events, now) {
  const at = new Date(now).toISOString();
  if (ALTS_OUT) await saveAltLadders(ALTS_OUT, "NBA", at, events.map(altGameOf));
  if (!LINES_OUT || !events.length) return;
  const name = (t) => t?.names?.long ?? t?.names?.medium ?? t?.teamID ?? "";
  const of = (e, x) => ({
    home: name(e.teams?.home),
    away: name(e.teams?.away),
    commence: e.status?.startsAt,
    ...x,
  });
  const sets = {
    sgo: events.map((e) => of(e, { books: booksOf(e) })).filter((g) => g.books.length),
    "sgo-props": events
      .map((e) => of(e, { id: e.eventID, props: playerPropsOf(e, COLLEGE_BOOKS) }))
      .filter((g) => g.props.length),
  };
  for (const [kind, games] of Object.entries(sets)) {
    if (!games.length) continue;
    const dir = join(LINES_OUT, kind, "nba");
    await mkdir(dir, { recursive: true });
    await writeFile(
      join(dir, `${at.slice(0, 13)}.json`),
      JSON.stringify({ at, source: "sgo", league: "NBA", games }),
    );
  }
}

async function pull(file, now) {
  const usage = (await sgo("/account/usage/"))?.data?.rateLimits?.["per-month"] ?? {};
  const used = num(usage["current-entities"]);
  const max = num(usage["max-entities"]);
  const left = used != null && max != null ? max - used : null;
  file.usage = { used, max, at: new Date(now).toISOString() };
  console.log(`SportsGameOdds month usage: ${used}/${max}`);
  const room = Math.min(30, KEEP !== "" ? (left ?? 15) - Number(KEEP) : roomFor("nba", left, now));
  const picksOnly = PICKS_ONLY || room <= 0;
  const events = [];
  if (picksOnly) {
    const spare = room > 0 ? Math.min(room, 4) : picksRoom(left, now);
    const games = (await pickGames(now)).slice(0, spare);
    console.log(
      `${left} events left this month: ${games.length} games with a top pick (room for ${spare})`,
    );
    for (const g of games) {
      const t = Date.parse(g.date);
      const r = await sgo(
        `/events/?${new URLSearchParams({
          leagueID: "NBA",
          oddsAvailable: "true",
          teamID: sgoTeamId(g.home.name, "NBA"),
          startsAfter: new Date(t - 3 * 3_600_000).toISOString(),
          startsBefore: new Date(t + 3 * 3_600_000).toISOString(),
          limit: "1",
        })}`,
      );
      events.push(...(r?.data ?? []));
    }
    if (room <= 0) file.skipped = { at: new Date(now).toISOString(), left };
  } else {
    const q = new URLSearchParams({
      leagueID: "NBA",
      oddsAvailable: "true",
      startsAfter: new Date(now).toISOString(),
      startsBefore: new Date(now + HOURS * 3_600_000).toISOString(),
      limit: String(room),
    });
    if (ALTS_OUT) q.set("includeAltLines", "true");
    events.push(...((await sgo(`/events/?${q}`))?.data ?? []));
    await saveLines(events, now);
  }
  const have = new Set(file.flags.map((f) => f.id));
  const seenStats = new Set();
  let added = 0;
  let props = 0;
  const prices = [];
  const more = [];
  const full = [];
  const quarters = [];
  for (const e of events) {
    const start = e.status?.startsAt;
    if (!start || e.status?.started) continue;
    // every book's game lines (halves, quarters, team totals, first-to-X races) for the Markets tab
    const g = {
      home: e.teams?.home?.names?.long ?? "",
      away: e.teams?.away?.names?.long ?? "",
      commence: start,
      at: new Date(now).toISOString(),
    };
    const books = booksOf(e);
    const mk = marketsOf(e);
    if (books.length) full.push({ ...g, books });
    if (mk.length) more.push({ ...g, full: fullLineOf(books), mk, pp: [] });
    // 1st-quarter player props, for scripts/nba/quarters/quarters.py
    const pp = periodPropsOf(e, HOOPS_PERIOD_STATS);
    if (pp.length) quarters.push({ ...g, home: espnName(g.home), away: espnName(g.away), pp });
    const bp = bestPricesOf(e);
    if (bp.length)
      prices.push({
        home: espnName(e.teams?.home?.names?.long ?? ""),
        away: espnName(e.teams?.away?.names?.long ?? ""),
        commence: start,
        at: new Date(now).toISOString(),
        bp,
      });
    for (const m of Object.values(e.odds ?? {})) if (m.playerID) seenStats.add(m.statID);
    const home = e.teams?.home?.names?.long ?? e.teams?.home?.names?.medium ?? "";
    const away = e.teams?.away?.names?.long ?? e.teams?.away?.names?.medium ?? "";
    for (const rec of propBooks(e).values()) {
      const edge = bestEdge(rec);
      if (!edge) continue;
      props += 1;
      const tier = tierOf(edge.ev);
      if (!tier) continue;
      const id = `${e.eventID}|${norm(rec.name)}|${rec.market}`;
      if (have.has(id)) {
        const f = file.flags.find((x) => x.id === id);
        if (f) f.seen = (f.seen ?? 1) + 1;
        continue;
      }
      have.add(id);
      added += 1;
      file.flags.push({
        id,
        event: e.eventID,
        start,
        date: etDay(start),
        home,
        away,
        player: rec.name,
        team: rec.team === "home" ? home : rec.team === "away" ? away : "",
        market: rec.market,
        side: edge.side,
        line: edge.line,
        book: BETTABLE[edge.book],
        price: edge.price,
        ev: Math.round(edge.ev * 1000) / 1000,
        chance: Math.round(edge.chance * 1000) / 1000,
        consLine: Math.round(edge.consLine * 10) / 10,
        consMean: Math.round(edge.consMean * 10) / 10,
        books: edge.books,
        tier,
        at: new Date(now).toISOString(),
        seen: 1,
      });
    }
  }
  console.log(`${events.length} games, ${props} props with 3+ books, ${added} new flags`);
  if (prices.length) {
    // the props board's best price across books (build-upcoming.mjs --prices <out>/nba/odds-api)
    const dir = join(OUT, "nba", "odds-api");
    await mkdir(dir, { recursive: true });
    await writeFile(
      join(dir, `sgo-${new Date(now).toISOString().slice(0, 13)}.json`),
      JSON.stringify(prices),
    );
    console.log(`best prices: ${prices.length} games → ${dir}`);
  }
  if (quarters.length) {
    const at = new Date(now).toISOString();
    const dir = join(OUT, "nba", "period-props");
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, `${at.slice(0, 13)}.json`), JSON.stringify({ at, games: quarters }));
    console.log(`1st-quarter player props: ${quarters.length} games`);
  }
  // the Markets tab's game lines (scripts/line-history/save-market-games.mjs <site>/markets/nba <more> <best>)
  if (more.length || full.length) {
    const at = new Date(now).toISOString();
    await mkdir(join(OUT, "nba"), { recursive: true });
    await writeFile(join(OUT, "nba", "more-markets.json"), JSON.stringify({ at, games: more }));
    await writeFile(join(OUT, "nba", "best-lines.json"), JSON.stringify({ at, games: full }));
    const stats = new Set(more.flatMap((x) => x.mk.map((r) => `${r[0]}:${r[1]}:${r[3]}`)));
    console.log(`game markets: ${more.length} games, ${stats.size} market types`);
  }
  if (!props) console.log(`player stat ids seen: ${[...seenStats].slice(0, 40).join(", ")}`);
  return added;
}

/** ESPN box score stats for one game, by normalized player name: { PTS, REB, AST, 3PT, MIN }. */
async function boxFor(date, home, away, cache) {
  const day = date.replace(/-/g, "");
  if (!cache.has(day))
    cache.set(
      day,
      get(`${ESPN}/scoreboard?dates=${day}`).catch(() => null),
    );
  const sb = await cache.get(day);
  const ev = (sb?.events ?? []).find((x) => {
    const names = (x.competitions?.[0]?.competitors ?? []).map((c) => norm(c.team?.displayName));
    return names.includes(norm(home)) && names.includes(norm(away));
  });
  if (!ev) return null;
  if (ev.status?.type?.completed !== true) return { pending: true };
  const key = `box:${ev.id}`;
  if (!cache.has(key))
    cache.set(
      key,
      get(`${ESPN}/summary?event=${ev.id}`).catch(() => null),
    );
  const s = await cache.get(key);
  const out = new Map();
  for (const team of s?.boxscore?.players ?? []) {
    const st = team.statistics?.[0];
    const labels = st?.labels ?? [];
    for (const a of st?.athletes ?? []) {
      const v = Object.fromEntries(labels.map((l, i) => [l, a.stats?.[i]]));
      const n = (x) => num(String(x ?? "").split("-")[0]);
      out.set(norm(a.athlete?.displayName), {
        PTS: n(v.PTS),
        REB: n(v.REB),
        AST: n(v.AST),
        "3PT": n(v["3PT"]),
        MIN: n(v.MIN),
        dnp: a.didNotPlay === true || !a.stats?.length,
      });
    }
  }
  return out;
}

async function grade(file, now) {
  const cache = new Map();
  let graded = 0;
  for (const f of file.flags) {
    if (f.res || Date.parse(f.start) > now - 3 * 3_600_000) continue;
    const box = await boxFor(f.date, f.home, f.away, cache);
    if (!box || box.pending) {
      if (now - Date.parse(f.start) > 3 * 86_400_000) f.res = "void"; // never found: don't hold it forever
      continue;
    }
    const p = box.get(norm(f.player));
    if (!p || p.dnp || !p.MIN) {
      f.res = "void"; // didn't play: books void the bet
      graded += 1;
      continue;
    }
    const v = p[f.market];
    if (v == null) continue;
    f.actual = v;
    f.res = v === f.line ? "push" : v > f.line === (f.side === "over") ? "win" : "loss";
    graded += 1;
  }
  return graded;
}

function record(flags) {
  const r = Object.fromEntries(TIERS.map(([t]) => [t, [0, 0, 0, 0]]));
  for (const f of flags) {
    const x = r[f.tier];
    if (!x || !f.res || f.res === "void") continue;
    if (f.res === "win") {
      x[0] += 1;
      x[3] += payout(f.price);
    } else if (f.res === "loss") {
      x[1] += 1;
      x[3] -= 1;
    } else x[2] += 1;
  }
  for (const x of Object.values(r)) x[3] = Math.round(x[3] * 100) / 100;
  return r;
}

async function main() {
  const now = Date.now();
  const season = seasonOf(new Date(now).toISOString());
  const path = join(OUT, "nba", `edges-${season}.json`);
  let file = { season, flags: [] };
  try {
    file = JSON.parse(await readFile(path, "utf8"));
  } catch {
    // first run of the season
  }
  if (PULL && KEY) await pull(file, now).catch((e) => console.log(`pull failed: ${e.message}`));
  else if (PULL) console.log("SPORTSGAMEODDS_API_KEY is not set; grading only.");
  const g = await grade(file, now);
  file.flags.sort((a, b) => a.start.localeCompare(b.start) || b.ev - a.ev);
  file.record = record(file.flags);
  file.updated = new Date(now).toISOString();
  file.rule = {
    tiers: Object.fromEntries(TIERS),
    k: Object.fromEntries(Object.values(MARKETS)),
    minBooks: 3,
  };
  await mkdir(join(OUT, "nba"), { recursive: true });
  await writeFile(path, JSON.stringify(file));
  console.log(`graded ${g}; record ${JSON.stringify(file.record)}; wrote ${path}`);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
