#!/usr/bin/env node
/**
 * NFL week 18: which playoff teams have nothing (or next to nothing) to play for, and whether the line and the
 * props say their quarterback is sitting. Fills in the "resting" teams for the ★ week 18 over by itself.
 *
 *   1. Math (seeding.mjs): every way week 18 can go. A playoff team's own result
 *        "none"  never changes its seed
 *        "small" can only change which home seed (2-4) or which road seed (5-7) it gets, with no bye in reach
 *        "real"  can change more than that
 *   2. Line: its spread against what this season's spreads say it should be (recent weeks count more).
 *   3. Quarterback: the books' passing props or the starters check (qb-starters.mjs) name someone else.
 * Resting = none or small, its usual QB started last week, and the line is 4+ points worse than it should be or
 * another QB is named. 2018-2025: with the line 4+ worse 20 of 24 sat their QB; without it 3 of 14.
 * Research: research/nfl/week18/, claude/nfl-week-18-stakes-jan-1-2027.md.
 *
 * Before week 17 is finished there's only a preview: the seeds each team can still get and its chance of having
 * nothing to play for. Nobody is marked resting until week 18 is the only week left.
 *
 *   node scripts/nfl/final-week.mjs --season 2026 --out site-repo   → <out>/nfl/final-week-<season>.json
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { norm } from "./qb-starters.mjs";
import { TEAMS, finalWeek, seeder, teamKey } from "./seeding.mjs";

export const FINAL_WEEK = 18;
/** Points worse than expected that count as the line confirming it. */
export const LINE_MOVE = 4;
const GAMES_CSV = "https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv";
const ESPN_WEEK =
  "https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard?seasontype=2&week=18&dates=";
const SITE = { LA: "LAR", WAS: "WSH" }; // nflverse → the site's (ESPN's) abbreviations
const site = (t) => SITE[t] ?? t;
const LEFT_MAX = 16;

/** What a team's own last game can change: "none", "small", "real", or "out" (eliminated). */
export function stakesOf(t) {
  if (t.out) return "out";
  if (!t.clinched) return "real";
  if (t.free) return "none";
  const low = Math.min(...t.seeds);
  const high = Math.max(...t.seeds);
  return (low >= 2 && high <= 4) || low >= 5 ? "small" : "real";
}

/** Team ratings from the season's spreads (ridge, halving every 4 weeks): spread for a game before `week`. */
export function expectedSpread(games, week) {
  const n = TEAMS.length;
  const size = n + 1;
  const A = Array.from({ length: size }, (_, i) => {
    const row = new Float64Array(size + 1);
    row[i] = i < n ? 0.3 : 0.01;
    return row;
  });
  for (const g of games) {
    if (g.week >= week || g.spread === null) continue;
    const w = 0.5 ** ((week - 1 - g.week) / 4);
    const x = [
      [TEAMS.indexOf(g.home), 1],
      [TEAMS.indexOf(g.away), -1],
      [n, g.neutral ? 0 : 1],
    ];
    for (const [i, a] of x) {
      for (const [j, b] of x) A[i][j] += w * a * b;
      A[i][size] += w * a * g.spread;
    }
  }
  for (let i = 0; i < size; i++) {
    for (let r = i + 1; r < size; r++) {
      const f = A[r][i] / A[i][i];
      if (f) for (let c = i; c <= size; c++) A[r][c] -= f * A[i][c];
    }
  }
  const v = new Float64Array(size);
  for (let i = size - 1; i >= 0; i--) {
    let s = A[i][size];
    for (let c = i + 1; c < size; c++) s -= A[i][c] * v[c];
    v[i] = s / A[i][i];
  }
  /** Home team's margin the market should expect. */
  return (home, away, neutral = false) =>
    v[TEAMS.indexOf(home)] - v[TEAMS.indexOf(away)] + (neutral ? 0 : v[n]);
}

/** A team's usual QB: most starts in its last 8 games. `healthy`: he also started the last one. */
export function usualQb(games, team) {
  const starts = games
    .filter((g) => g.margin !== null && (g.home === team || g.away === team))
    .sort((a, b) => a.week - b.week)
    .map((g) => (g.home === team ? g.homeQb : g.awayQb))
    .filter((q) => q.name);
  const count = new Map();
  for (const q of starts.slice(-8)) count.set(q.name, (count.get(q.name) ?? 0) + 1);
  const top = [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  return { name: top, healthy: !!top && starts.at(-1).name === top };
}

/** Is this team resting, and why: see the top of the file. `move` = points worse (-) than expected. */
export function restingCall({ stakes, healthy, move, otherQb }) {
  if (stakes !== "none" && stakes !== "small") return null;
  if (!healthy) return null;
  const line = move !== null && move <= -LINE_MOVE;
  if (line && otherQb) return "line and quarterback";
  if (line) return "line";
  return otherQb ? "quarterback" : null;
}

/** A games.csv row as used here. Spreads and margins are the home team's (positive = home favored / won). */
export function readGames(text, season) {
  const split = (line) => {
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
  };
  const [head, ...rows] = text.split(/\r?\n/).filter(Boolean);
  const h = split(head);
  const num = (v) => (v === "" || v === "NA" || v === undefined ? null : Number(v));
  return rows
    .map((l) => {
      const f = split(l);
      return Object.fromEntries(h.map((k, i) => [k, f[i] ?? ""]));
    })
    .filter((r) => Number(r.season) === season && r.game_type === "REG")
    .map((r) => ({
      espnId: String(r.espn ?? ""),
      week: Number(r.week),
      date: r.gameday,
      home: teamKey(r.home_team),
      away: teamKey(r.away_team),
      margin: num(r.result),
      spread: num(r.spread_line),
      neutral: r.location === "Neutral",
      homeQb: { name: r.home_qb_name === "NA" ? "" : r.home_qb_name },
      awayQb: { name: r.away_qb_name === "NA" ? "" : r.away_qb_name },
    }));
}

/** QBs the books post passing props for, by "<ESPN event id>|<team>". */
export function bookQbs(upcoming) {
  const out = new Map();
  for (const g of Array.isArray(upcoming) ? upcoming : [])
    for (const [player, team, market] of g.props ?? [])
      if (market === "Pass yds" || market === "Pass att" || market === "Completions") {
        const k = `${g.id}|${team}`;
        out.set(k, (out.get(k) ?? new Set()).add(player));
      }
  return out;
}

/**
 * The file's contents. `last` = the previous file: games already started keep what it said, and the preview
 * isn't worked out again until a result changes.
 */
export function build(
  games,
  { season, upcoming, starters, lines = {}, started = () => false, last, now },
) {
  const done = games.filter((g) => g.margin !== null);
  const left = games.filter((g) => g.margin === null);
  const finals = games.filter((g) => g.week === FINAL_WEEK);
  const settled = left.length > 0 && left.every((g) => g.week === FINAL_WEEK);
  const out = {
    updatedAt: now,
    season,
    week: FINAL_WEEK,
    settled,
    results: done.length,
    teams: {},
  };
  const keep = last?.season === season ? (last.teams ?? {}) : {};
  const s = seeder(done, left);
  const row = new Uint8Array(TEAMS.length);

  if (!left.length) return { ...out, settled: true, teams: keep };
  if (!settled) {
    if (left.some((g) => g.week < FINAL_WEEK - 1)) return out;
    if (last?.season === season && !last.settled && last.results === done.length)
      return { ...out, teams: keep };
    const spread = expectedSpread(games, FINAL_WEEK);
    const before = left.filter((g) => g.week < FINAL_WEEK);
    const reach = TEAMS.map(() => new Set());
    for (let n = 0; n < 100_000; n++) {
      s.run(Math.floor(Math.random() * 2 ** left.length), row);
      for (let i = 0; i < row.length; i++) reach[i].add(row[i]);
    }
    const tally = {};
    const runs = 60;
    for (let n = 0; n < runs; n++) {
      const played = before.map((g) => {
        const m = g.spread ?? spread(g.home, g.away, g.neutral);
        return { ...g, margin: Math.random() < 1 / (1 + Math.exp(-m / 7.6)) ? 3 : -3 };
      });
      for (const t of finalWeek([...done, ...played], finals)) {
        const k = stakesOf(t);
        const c = (tally[t.team] ??= { none: 0, small: 0 });
        if (k in c) c[k] += 1;
      }
    }
    TEAMS.forEach((t, i) => {
      if (reach[i].size === 1 && reach[i].has(0)) return;
      const g = finals.find((x) => x.home === t || x.away === t);
      out.teams[site(t)] = {
        espnId: g?.espnId ?? null,
        opp: g ? site(g.home === t ? g.away : g.home) : null,
        home: g?.home === t,
        seeds: [...reach[i]].sort((a, b) => (a || 99) - (b || 99)),
        nothing: tally[t] ? tally[t].none / runs : 0,
        small: tally[t] ? tally[t].small / runs : 0,
      };
    });
    return out;
  }

  const expected = expectedSpread(games, FINAL_WEEK);
  const posted = bookQbs(upcoming);
  const byTeam = new Map(
    left.length <= LEFT_MAX ? finalWeek(done, left).map((t) => [teamKey(t.team), t]) : [],
  );
  for (const g of finals)
    for (const side of ["home", "away"]) {
      const team = g[side];
      const name = site(team);
      const t = byTeam.get(team);
      if (!t || started(g)) {
        // kicked off: what was said before the game stands
        if (keep[name] && "stakes" in keep[name]) out.teams[name] = keep[name];
        continue;
      }
      const stakes = stakesOf(t);
      if (stakes === "out") continue;
      const sign = side === "home" ? 1 : -1;
      const line = lines[g.espnId] ?? g.spread;
      const should = sign * expected(g.home, g.away, g.neutral);
      const move = line === null ? null : sign * line - should;
      const usual = usualQb(games, team);
      const books = [...(posted.get(`${g.espnId}|${name}`) ?? [])];
      const fix = starters?.games?.[g.espnId]?.[side]?.name ?? null;
      const named = books.length === 1 ? books[0] : fix;
      const other = !!named && !!usual.name && norm(named) !== norm(usual.name);
      const why = restingCall({ stakes, healthy: usual.healthy, move, otherQb: other });
      const r1 = (x) => Math.round(x * 10) / 10;
      out.teams[name] = {
        espnId: g.espnId,
        opp: site(side === "home" ? g.away : g.home),
        home: side === "home",
        seeds: t.seeds,
        ifWin: t.ifWin,
        ifLose: t.ifLose,
        stakes,
        // the team's own spread, negative = favored
        line: line === null ? null : -sign * line || 0,
        should: r1(-should) || 0,
        move: move === null ? null : r1(move),
        qb: usual.name,
        named,
        resting: why !== null,
        why,
      };
    }
  return out;
}

async function get(url, json) {
  for (let i = 0; i < 3; i += 1) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
      if (res.ok) return json ? await res.json() : await res.text();
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
  }
  return null;
}

async function main() {
  const args = process.argv.slice(2);
  const opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
  const season = Number(opt("--season", "2026"));
  const dir = join(opt("--out", "out"), "nfl");
  const read = (f) =>
    readFile(join(dir, f), "utf8")
      .then(JSON.parse)
      .catch(() => null);
  const text = await get(GAMES_CSV, false);
  if (!text) throw new Error("nflverse games unavailable");
  const games = readGames(text, season);
  const last = games.filter((g) => g.margin === null).map((g) => g.week);
  if (!last.length || Math.min(...last) < FINAL_WEEK - 1) {
    console.log("not the last two weeks: nothing to do");
    return;
  }
  // ESPN's week 18 board: which games have kicked off, and the current spread
  const board = await get(`${ESPN_WEEK}${season}`, true);
  const lines = {};
  const going = new Set();
  const byId = new Map(games.map((g) => [g.espnId, g]));
  for (const e of board?.events ?? []) {
    const g = byId.get(String(e.id));
    const c = e.competitions?.[0];
    if (!g || g.week !== FINAL_WEEK || !c) continue;
    if (c.status?.type?.state !== "pre") going.add(g.espnId);
    const o = (c.odds ?? []).find((x) => /draft/i.test(x.provider?.name ?? "")) ?? c.odds?.[0];
    if (typeof o?.spread === "number") lines[g.espnId] = -o.spread;
  }
  const file = join(dir, `final-week-${season}.json`);
  const out = build(games, {
    season,
    upcoming: await read("upcoming.json"),
    starters: await read(`qb-starters-${season}.json`),
    lines,
    started: (g) => going.has(g.espnId),
    last: await read(`final-week-${season}.json`),
    now: new Date().toISOString(),
  });
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, `${JSON.stringify(out, null, 1)}\n`);
  const resting = Object.entries(out.teams).filter(([, t]) => t.resting);
  console.log(
    `${out.settled ? "week 18 set" : "preview"}: ${Object.keys(out.teams).length} teams, resting: ${
      resting.map(([t, x]) => `${t} (${x.why})`).join(", ") || "none"
    } → ${file}`,
  );
}

if (process.argv[1]?.endsWith("final-week.mjs"))
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
