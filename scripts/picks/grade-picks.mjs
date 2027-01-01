#!/usr/bin/env node
/**
 * Grades the recorded picks (nba-picks.ts, cbb-picks.ts, football-picks.ts) once their games are final, at
 * the line each pick was first seen, and rebuilds one season file per league for the site's "Live results"
 * panel:
 *   <dir>/<league>/season-<YYYY-YY>.json
 *   { updated, picks: [{ id, day, game, tip, market, pick, line, latest, close, model, edge, best, tag,
 *     note, score: [away, home] | null, result: "win"|"loss"|"push"|null, clv }] }
 * close = ESPN's closing line once the game is final (pickcenter), else the last line seen before tip.
 * clv = points the closing line moved toward the pick from the line it was posted at (beat the close > 0).
 *
 *   node scripts/picks/grade-picks.mjs <picks-dir> [league...]      (default: every league)
 */
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const DIR = process.argv[2] ?? "picks";
const LEAGUES = {
  nba: "basketball/nba",
  cbb: "basketball/mens-college-basketball",
  wcbb: "basketball/womens-college-basketball",
  nfl: "football/nfl",
  cfb: "football/college-football",
  nhl: "hockey/nhl",
  mlb: "baseball/mlb",
  wnba: "basketball/wnba",
};

/**
 * The closing line from a finished game's ESPN summary: { total, home } where home is the home team's
 * spread. pickcenter "details" reads "KC -3.5" (the favorite and its number) or "EVEN".
 */
export function closeFrom(summary) {
  const pc = (summary?.pickcenter ?? []).find((x) => x && (x.details || x.overUnder != null));
  if (!pc) return null;
  const total = typeof pc.overUnder === "number" && pc.overUnder > 0 ? pc.overUnder : null;
  let home = null;
  const d = String(pc.details ?? "").trim();
  const teams = summary?.header?.competitions?.[0]?.competitors ?? [];
  const abbrOf = (h) =>
    String(teams.find((x) => x.homeAway === h)?.team?.abbreviation ?? "").toUpperCase();
  if (/^(even|pk|pick)/i.test(d)) home = 0;
  else {
    const m = d.match(/^(\S+)\s+([+-]?\d+(?:\.\d+)?)$/);
    if (m) {
      const pts = Math.abs(Number(m[2]));
      const fav = m[1].toUpperCase();
      if (fav === abbrOf("home")) home = -pts;
      else if (fav === abbrOf("away")) home = pts;
    }
  }
  const ml = (h) => {
    const v = Number(pc?.[`${h}TeamOdds`]?.moneyLine);
    return Number.isFinite(v) && v !== 0 ? v : null;
  };
  const mlHome = ml("home");
  const mlAway = ml("away");
  if (total === null && home === null && mlHome === null) return null;
  return mlHome !== null && mlAway !== null ? { total, home, mlHome, mlAway } : { total, home };
}

/** Profit of 1 unit at American odds `price`. */
const payout = (price) => (price > 0 ? price / 100 : 100 / -price);
/** No-vig chance of the side priced `a` against `b`. */
const noVig = (a, b) => {
  const q = (x) => (x > 0 ? 100 / (x + 100) : -x / (-x + 100));
  return q(a) / (q(a) + q(b));
};

async function get(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
      if (r.ok) return await r.json();
      if (r.status === 404) return null;
    } catch {
      // retry
    }
    await new Promise((res) => setTimeout(res, 800 * (i + 1)));
  }
  return null;
}

/** MLB and WNBA seasons are calendar years ("2027"); the rest run fall to spring ("2026-27"). */
const seasonFor = (league, day) =>
  league === "mlb" || league === "wnba" ? day.slice(0, 4) : seasonOf(day);
const seasonOf = (day) => {
  const [y, m] = day.split("-").map(Number);
  const end = m >= 8 ? y + 1 : y;
  return `${end - 1}-${String(end).slice(2)}`;
};

/** Totals logged with the price they were posted at. */
const PRICED = new Set(["shots-total", "new-starter", "wrigley-in", "model-under"]);

/**
 * Result and closing-line value for one pick, given the final score [away, home]. Moneyline picks
 * (NHL) also get `units` at the logged price, and clv = how many points the pick side's no-vig
 * chance rose from the price it was logged at to the close (beat the close > 0).
 */
export function grade(p, score) {
  const [away, home] = p.game.split(" @ ");
  let result = null;
  let clv = null;
  if (p.market === "moneyline") {
    const pickHome = p.pick.split(" ")[0] === home;
    let units = null;
    if (score) {
      const won = pickHome ? score[1] > score[0] : score[0] > score[1];
      result = score[0] === score[1] ? "push" : won ? "win" : "loss";
      units =
        result === "win"
          ? Math.round(payout(p.price ?? p.line) * 100) / 100
          : result === "loss"
            ? -1
            : 0;
    }
    const c = p.closeMl;
    if (c && p.openHome != null && p.openAway != null) {
      const at = pickHome ? noVig(p.openHome, p.openAway) : noVig(p.openAway, p.openHome);
      const end = pickHome ? noVig(c[1], c[0]) : noVig(c[0], c[1]);
      clv = Math.round((end - at) * 1000) / 10;
    }
    return { result, clv, units };
  }
  if (p.market === "total") {
    const over = p.pick.startsWith("Over");
    const dir = over ? 1 : -1;
    if (score) {
      const t = score[0] + score[1];
      result = t === p.line ? "push" : t > p.line === over ? "win" : "loss";
    }
    const end = p.close ?? p.latest;
    if (end != null) clv = Math.round((end - p.line) * dir * 10) / 10;
    // totals logged with their price (NHL, MLB): profit at it
    if (PRICED.has(p.tag)) {
      const units =
        result === "win" ? Math.round(payout(p.price) * 100) / 100 : result === "loss" ? -1 : 0;
      return { result, clv, units: result ? units : null };
    }
  } else {
    // spread: `line` and `latest` are the home team's number
    const pickHome = p.pick.split(" ")[0] === home;
    if (score) {
      const m = score[1] - score[0] + p.line;
      result = m === 0 ? "push" : m > 0 === pickHome ? "win" : "loss";
    }
    const end = p.close ?? p.latest;
    if (end != null) clv = Math.round((pickHome ? p.line - end : end - p.line) * 10) / 10;
  }
  void away;
  return { result, clv };
}

/**
 * What shopping is worth: the same pick at the best big book and at DraftKings, both from the one save of lines
 * scripts/picks/best-price.ts noted on it. Null until it's final, or when DraftKings had no number.
 */
export function gradeShop(p, score) {
  const s = p.shop;
  if (!s || !score || s.dkLine == null || s.dkPrice == null || s.price == null) return null;
  const at = (line, price) => {
    let v;
    if (p.market === "total") {
      v = (score[0] + score[1] - line) * (p.pick.startsWith("Over") ? 1 : -1);
    } else {
      const m = score[1] - score[0];
      v = (p.pick.split(" ")[0] === p.game.split(" @ ")[1] ? m : -m) + line;
    }
    return v > 0 ? payout(price) : v < 0 ? -1 : 0;
  };
  const r = (n) => Math.round(n * 1000) / 1000;
  return { best: r(at(s.line, s.price)), dk: r(at(s.dkLine, s.dkPrice)) };
}

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const etDay = (iso) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/New_York" });

/**
 * What a game that should be over but isn't means for its bet: "void", a new start time, or null (wait).
 * A game put back by up to a week keeps its bets, at its new time. Baseball's don't: sportsbooks refund a game
 * not played that day. A postponed game with no new date is void after three days.
 */
export function rescheduled(league, tip, status, date, now) {
  if (status === "STATUS_CANCELED") return "void";
  const was = Date.parse(tip);
  const is = Date.parse(date ?? "");
  const moved = Number.isFinite(is) && Math.abs(is - was) > 0.5 * HOUR;
  if (moved) {
    if (league === "mlb" ? etDay(date) !== etDay(tip) : Math.abs(is - was) > 7 * DAY) return "void";
    return date;
  }
  if (status !== "STATUS_POSTPONED") return null;
  return league === "mlb" || now - was > 3 * DAY ? "void" : null;
}

/**
 * One copy of each open pick, in its game's day: a game that moves to another day is found again there by the pick
 * job. The first one posted stays (its line is the bet), at the newest start time. `docs` is file name -> data,
 * changed in place; returns the names of the files that changed.
 */
export function onePerGame(docs, stamp = new Date().toISOString()) {
  const changed = new Set();
  const seen = new Map();
  for (const [f, d] of docs)
    for (const p of d.picks ?? [])
      if (!p.score && !p.void) seen.set(p.id, [...(seen.get(p.id) ?? []), [f, p]]);
  for (const list of seen.values()) {
    const by = (k) => (a, b) => String(a[1][k] ?? "").localeCompare(String(b[1][k] ?? ""));
    const [, keep] = [...list].sort(by("firstSeen"))[0];
    const [, newest] = [...list].sort(by("lastSeen")).at(-1);
    const home = `${etDay(newest.tip)}.json`;
    if (list.length === 1 && list[0][0] === home) continue;
    const pick = { ...keep, tip: newest.tip, lastSeen: newest.lastSeen ?? keep.lastSeen };
    if (pick.tip !== keep.tip) pick.movedFrom = keep.movedFrom ?? keep.tip;
    for (const [f, p] of list) {
      const d = docs.get(f);
      d.picks = d.picks.filter((x) => x !== p);
      changed.add(f);
    }
    if (!docs.has(home)) docs.set(home, { day: home.slice(0, 10), updated: stamp, picks: [] });
    docs.get(home).picks.push(pick);
    changed.add(home);
  }
  return changed;
}

async function main() {
  const now = Date.now();
  const only = process.argv.slice(3);
  for (const [league, path] of Object.entries(LEAGUES)) {
    if (only.length && !only.includes(league)) continue;
    let files = [];
    try {
      files = (await readdir(join(DIR, league)))
        .filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f))
        .sort();
    } catch {
      continue;
    }
    const seasons = new Map();
    let graded = 0;
    const docs = new Map();
    for (const f of files) docs.set(f, JSON.parse(await readFile(join(DIR, league, f), "utf8")));
    const dirty = onePerGame(docs);
    for (const [f, data] of docs) {
      for (const p of data.picks ?? []) {
        if (p.score || p.void || Date.parse(p.tip) > now - 2.5 * 3_600_000) continue;
        const id = p.id.match(/^\d+/)?.[0];
        if (!id) continue;
        const s = await get(
          `https://site.api.espn.com/apis/site/v2/sports/${path}/summary?event=${id}`,
        );
        const c = s?.header?.competitions?.[0];
        const st = c?.status?.type;
        if (!st?.completed) {
          const next = rescheduled(league, p.tip, st?.name, c?.date, now);
          if (next === "void") {
            p.score = null;
            p.void = true;
          } else if (next) {
            p.movedFrom ??= p.tip;
            p.tip = next;
          }
          if (next) dirty.add(f);
          continue;
        }
        const sc = (h) => Number(c.competitors.find((x) => x.homeAway === h)?.score);
        p.score = [sc("away"), sc("home")];
        const close = closeFrom(s);
        if (p.market === "moneyline") {
          if (close?.mlHome != null && close?.mlAway != null) {
            p.closeMl = [close.mlAway, close.mlHome];
            p.close = p.pick.split(" ")[0] === p.game.split(" @ ")[1] ? close.mlHome : close.mlAway;
          }
        } else {
          const c2 = close ? (p.market === "total" ? close.total : close.home) : null;
          if (c2 != null) p.close = c2;
        }
        dirty.add(f);
        graded++;
      }
    }
    for (const f of onePerGame(docs)) dirty.add(f);
    for (const f of dirty)
      await writeFile(join(DIR, league, f), JSON.stringify(docs.get(f), null, 1));
    for (const [f, data] of [...docs].sort(([a], [b]) => a.localeCompare(b))) {
      const day = f.slice(0, 10);
      const list = seasons.get(seasonFor(league, day)) ?? [];
      for (const p of data.picks ?? []) {
        if (p.void) continue;
        const { result, clv, units } = grade(p, p.score ?? null);
        list.push({
          id: p.id,
          day,
          game: p.game,
          tip: p.tip,
          market: p.market,
          pick: p.pick,
          line: p.line,
          latest: p.latest ?? null,
          close: p.close ?? null,
          model: p.model,
          edge: p.edge,
          best: Boolean(p.best),
          tag: p.tag ?? (p.best ? "star" : "lean"),
          ...(p.stars ? { stars: p.stars } : {}),
          ...(p.shop ? { shop: { ...p.shop, units: gradeShop(p, p.score ?? null) } } : {}),
          ...(p.note ? { note: p.note } : {}),
          // the site stopped showing it well before kickoff (lines or the forecast moved)
          ...(p.lastSeen && Date.parse(p.lastSeen) < Date.parse(p.tip) - 12 * 3_600_000
            ? { dropped: true }
            : {}),
          score: p.score ?? null,
          result,
          clv,
          ...(p.market === "moneyline"
            ? { price: p.price ?? p.line, units }
            : PRICED.has(p.tag)
              ? { price: p.price, units }
              : {}),
        });
      }
      seasons.set(seasonFor(league, day), list);
    }
    for (const [season, picks] of seasons)
      await writeFile(
        join(DIR, league, `season-${season}.json`),
        JSON.stringify({ updated: new Date().toISOString(), picks }),
      );
    console.log(
      `${league}: graded ${graded} new; ${[...seasons].map(([s, l]) => `${s} ${l.length} picks`).join(", ")}`,
    );
  }
}

if (import.meta.url === `file://${process.argv[1]}`)
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
