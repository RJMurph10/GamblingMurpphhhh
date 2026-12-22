#!/usr/bin/env node
/**
 * Men's college basketball player props with results. Two steps, both on the props-site branch:
 *   1. box scores: every finished game in cbb/season-<season>.json, one ESPN summary each, saved once in
 *      cbb/box/<ET day>.json  { gameId: { teamId: { athleteId: [name, min, pts, reb, ast, 3pm, stl, blk, to] } } }
 *      (all teams, not only the ones with props, so a player's earlier games can project his line)
 *   2. grading: each saved board (cbb/props/<ET day>.json) matched to its ESPN game, in the shape every other
 *      league's prop history uses: cbb/<season>/<ET day>.json
 *      [{ id, date, name, away, home, props: [[player, team, market, line, over, under, actual, dnp?]] }]
 *      and cbb/index.json { seasons: { "2026-27": [days] } }.
 * Lines are the morning pull's. DraftKings posts only overs on college props, so a missing under takes the best
 * under another book had at the same line (null when none did).
 *
 *   node scripts/cbb/grade-cbb-props.mjs --site props-site [--season 2026-27] [--max 4000]
 */
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { etDay } from "./build-cbb-props.mjs";

const args = process.argv.slice(2);
const opt = (n, d) => {
  const i = args.indexOf(`--${n}`);
  return i >= 0 ? args[i + 1] : d;
};
const SUMMARY =
  "https://site.api.espn.com/apis/site/v2/sports/basketball/mens-college-basketball/summary?event=";
const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  Accept: "application/json",
};
const COLS = ["MIN", "PTS", "REB", "AST", "3PT", "STL", "BLK", "TO"];
const PARTS = {
  Points: [2],
  Rebounds: [3],
  Assists: [4],
  "3-pointers": [5],
  "Pts+Reb+Ast": [2, 3, 4],
  "Pts+Reb": [2, 3],
  "Pts+Ast": [2, 4],
  "Reb+Ast": [3, 4],
  Steals: [6],
  Blocks: [7],
  Turnovers: [8],
};

const readJson = (f, d) =>
  readFile(f, "utf8").then(
    (t) => JSON.parse(t),
    () => d,
  );

/** The current season's label ("2026-27"): it turns over in July. */
export function seasonLabel(now = new Date()) {
  const y = now.getUTCFullYear() - (now.getUTCMonth() < 6 ? 1 : 0);
  return `${y}-${String((y + 1) % 100).padStart(2, "0")}`;
}

/** An ESPN summary's box score as { teamId: { athleteId: [name, min, pts, reb, ast, 3pm, stl, blk, to] } }. */
export function boxOf(summary) {
  const out = {};
  for (const t of summary?.boxscore?.players ?? []) {
    const tid = String(t?.team?.id ?? "");
    const st = t?.statistics?.[0];
    const labels = (st?.names ?? st?.labels ?? []).map((x) => String(x).toUpperCase());
    const at = COLS.map((c) => labels.indexOf(c));
    if (!tid || at[0] < 0) continue;
    for (const a of st.athletes ?? []) {
      const id = String(a?.athlete?.id ?? "");
      if (!id) continue;
      // "3PT" is made-attempted ("2-5")
      const v = at.map((i) => {
        const raw = String(a.stats?.[i] ?? "").split("-")[0];
        const n = Number(raw);
        return i >= 0 && raw !== "" && Number.isFinite(n) ? n : null;
      });
      // no minutes: he dressed but didn't play
      (out[tid] ??= {})[id] = [
        a.athlete.displayName ?? "",
        a.didNotPlay ? 0 : (v[0] ?? 0),
        ...v.slice(1),
      ];
    }
  }
  return out;
}

const teamWords = (s) =>
  new Set(
    s
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/&/g, " and ")
      .replace(/\b(st|saint)\b\.?/g, "state")
      .replace(/['’]/g, "")
      .replace(/[^a-z0-9 ]/g, " ")
      .split(/\s+/)
      .filter(Boolean),
  );
/** Share of the words the two names have in common (1 = the same words). */
export function teamScore(a, b) {
  const x = teamWords(a);
  const y = teamWords(b);
  const n = [...x].filter((w) => y.has(w)).length;
  return n ? n / (x.size + y.size - n) : 0;
}

/**
 * The finished ESPN game for a board, among the games within 6 hours: the best match on both schools
 * (either way round, neutral sites), at least half the words for each school. Null when none is.
 * games: [id, date, homeId, homeScore, awayId, awayScore]; teams: { id: [abbr, name, school] }
 */
export function espnGame(board, games, teams) {
  const t = Date.parse(board.commence);
  const s = (pull, id) =>
    Math.max(0, ...(teams[id] ?? []).slice(1, 3).map((n) => teamScore(pull, n)));
  let best = null;
  for (const g of games) {
    if (Math.abs(Date.parse(g[1]) - t) > 6 * 3_600_000) continue;
    for (const flipped of [false, true]) {
      const [h, a] = flipped ? [g[4], g[2]] : [g[2], g[4]];
      const [x, y] = [s(board.home, h), s(board.away, a)];
      // one school spelled its own way ("UConn") is fine when the other is exact
      if (Math.min(x, y) < 0.5 && Math.max(x, y) < 1) continue;
      if (!best || x + y > best.score) best = { game: g, flipped, score: x + y };
    }
  }
  return best;
}

const playerName = (s) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[.'’-]/g, "")
    .replace(/\b(jr|sr|ii|iii|iv|v)\b/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** A player's box line on his team: the same name, else the only one with his last name and first initial. */
export function playerLine(name, team) {
  const n = playerName(name);
  const rows = Object.values(team ?? {});
  const same = rows.filter((r) => playerName(r[0]) === n);
  if (same.length === 1) return same[0];
  const key = (x) => `${x[0]} ${x.split(" ").slice(1).join(" ")}`;
  const near = rows.filter((r) => key(playerName(r[0])) === key(n));
  return near.length === 1 ? near[0] : null;
}

/** One board graded from its game's box score. */
export function gradeBoard(board, match, teams, box) {
  const [id, date, homeId, homeScore, awayId, awayScore] = match.game;
  const side = (s) => ((s === "home") !== match.flipped ? homeId : awayId);
  const team = (t, score) => ({ abbr: teams[t]?.[0] ?? "", name: teams[t]?.[1] ?? "", score });
  let missing = 0;
  const props = board.props.map(([player, s, market, line, over, under]) => {
    const row = playerLine(player, box?.[side(s)]);
    const parts = (PARTS[market] ?? []).map((i) => row?.[i] ?? null);
    const dnp = Boolean(row) && !row[1];
    const actual =
      dnp || !parts.length || parts.some((x) => x == null) ? null : parts.reduce((a, b) => a + b);
    if (actual == null && !dnp) missing += 1;
    return [
      player,
      teams[side(s)]?.[0] ?? "",
      market,
      line,
      over,
      under ?? board.bp?.[`${player}|${market}`]?.[2] ?? null,
      actual,
      ...(dnp ? [1] : []),
    ];
  });
  const [away, home] = [team(awayId, awayScore), team(homeId, homeScore)];
  return { game: { id, date, name: `${away.abbr} @ ${home.abbr}`, away, home, props }, missing };
}

async function get(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(25_000) });
      if (r.ok) return await r.json();
      if (r.status === 404) return null;
    } catch {
      // retry
    }
    await new Promise((res) => setTimeout(res, 1000 * (i + 1)));
  }
  return null;
}

async function main() {
  const root = join(opt("site", "props-site"), "cbb");
  const season = opt("season", seasonLabel());
  const file = await readJson(join(root, `season-${season}.json`), null);
  if (!file) throw new Error(`no cbb/season-${season}.json`);
  const finals = file.games.filter((g) => g[3] != null && g[5] != null && g[3] + g[5] > 0);

  // 1. box scores not saved yet, the days with prop boards first, then newest first
  await mkdir(join(root, "box"), { recursive: true });
  const boards = (await readdir(join(root, "props")).catch(() => []))
    .filter((f) => f.endsWith(".json"))
    .map((f) => f.slice(0, 10));
  const box = new Map();
  for (const day of new Set(finals.map((g) => etDay(g[1]))))
    box.set(day, await readJson(join(root, "box", `${day}.json`), {}));
  const todo = finals
    .filter((g) => !box.get(etDay(g[1]))[g[0]])
    .sort(
      (a, b) =>
        boards.includes(etDay(b[1])) - boards.includes(etDay(a[1])) || b[1].localeCompare(a[1]),
    )
    .slice(0, Number(opt("max", 4000)));
  let saved = 0;
  const touched = new Set();
  for (let i = 0; i < todo.length; i += 4)
    await Promise.all(
      todo.slice(i, i + 4).map(async (g) => {
        const b = boxOf(await get(SUMMARY + g[0]));
        if (!Object.keys(b).length) return;
        box.get(etDay(g[1]))[g[0]] = b;
        touched.add(etDay(g[1]));
        saved += 1;
      }),
    );
  for (const day of touched)
    await writeFile(join(root, "box", `${day}.json`), JSON.stringify(box.get(day)));
  console.log(`box scores: ${saved} of ${todo.length} new games saved`);

  // 2. grade every board whose game is over
  await mkdir(join(root, season), { recursive: true });
  const days = [];
  let [games, unmatched, props, missing] = [0, 0, 0, 0];
  for (const day of boards.sort()) {
    const graded = [];
    for (const b of await readJson(join(root, "props", `${day}.json`), [])) {
      const m = espnGame(b, finals, file.teams);
      const bx = m && box.get(etDay(m.game[1]))?.[m.game[0]];
      if (!bx) {
        unmatched += 1;
        if (!m) console.log(`no finished game for ${b.away} @ ${b.home} ${b.commence}`);
        continue;
      }
      const g = gradeBoard(b, m, file.teams, bx);
      graded.push(g.game);
      games += 1;
      props += g.game.props.length;
      missing += g.missing;
    }
    if (!graded.length) continue;
    days.push(day);
    await writeFile(join(root, season, `${day}.json`), JSON.stringify(graded));
  }
  const index = await readJson(join(root, "index.json"), { seasons: {} });
  index.seasons[season] = days;
  await writeFile(join(root, "index.json"), JSON.stringify(index));
  console.log(
    `graded ${games} games, ${props} props (${missing} without a box line); ${unmatched} boards not final or not matched`,
  );
}

if (process.argv[1]?.endsWith("grade-cbb-props.mjs"))
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
