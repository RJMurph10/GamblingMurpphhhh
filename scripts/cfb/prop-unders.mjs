#!/usr/bin/env node
/**
 * College football prop unders (tracked rule, Dec 22, 2026): the under on a quarterback's passing (yards,
 * attempts, completions, TDs) or a player's receiving (yards, receptions) when his plain season average is
 * 20%+ below the line, with 4+ earlier games and the under at -160 or better.
 * Research (claude/college-prop-edges.md): settings picked on 2024-25, then 2026 at real closing prices
 * 267-160, +16.5%. Rushing and longest plays didn't hold up and are left out.
 *
 *   node scripts/cfb/prop-unders.mjs --site props-site [--refresh --logs out/cfb]
 *
 * --refresh saves new finished games' box scores (every FBS game, one free ESPN summary each) to
 *   <logs>/logs-<season>.json { games: { id: { d: date, tm: [abbr, abbr], p: [[player, team, ...STATS]],
 *   t: [who an incompletion was thrown to] } } }
 * Every run writes cfb/prop-unders-<season>.json:
 *   record  the season replayed at each game's closing line: [wins, losses, pushes, units]; picks: the bets
 *   live    the same for picks this job posted before kickoff, at the line and price when first posted
 *   posted  those picks; the ones still to play are the slate
 */
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { boxFrom } from "../line-history/prop-grading.mjs";
import { get, norm, seasonOf, shortName, SUMMARY, targets } from "./grade-cfb-props.mjs";

export const GAP = 0.2;
export const MIN_GAMES = 4;
export const WORST_PRICE = -160;
const STATS = ["Pass att", "Completions", "Pass yds", "Pass TDs", "Receptions", "Rec yds"];
export const MARKETS = new Set(STATS);

const args = process.argv.slice(2);
const opt = (n, d) => {
  const i = args.indexOf(`--${n}`);
  return i >= 0 ? args[i + 1] : d;
};
const readJson = (f, d) =>
  readFile(f, "utf8").then(
    (t) => JSON.parse(t),
    () => d,
  );
const num = (v) => {
  const n = Number(String(v ?? "").split("/")[0]);
  return Number.isFinite(n) ? n : 0;
};

/** A finished game's log entry from its ESPN summary, or null while it isn't final. */
export function logOf(summary) {
  const comp = summary?.header?.competitions?.[0];
  if (!comp?.status?.type?.completed || !summary?.boxscore?.players?.length) return null;
  const p = [];
  for (const r of Object.values(boxFrom(summary, "cfb"))) {
    // anyone who threw, ran or caught: a game without a pass or a catch counts as 0
    if (!["passing.YDS", "rushing.YDS", "receiving.YDS"].some((k) => r.s[k] != null)) continue;
    p.push([
      r.n,
      r.tm,
      num(String(r.s["passing.C/ATT"] ?? "").split("/")[1]),
      num(r.s["passing.C/ATT"]),
      num(r.s["passing.YDS"]),
      num(r.s["passing.TD"]),
      num(r.s["receiving.REC"]),
      num(r.s["receiving.YDS"]),
    ]);
  }
  return {
    d: comp.date ?? summary.header.competitions[0].date,
    tm: (comp.competitors ?? []).map((c) => c.team?.abbreviation ?? ""),
    p,
    t: [...targets(summary)],
  };
}

/** avg(player, team, market, before) → [season average, games] over his earlier games this season. */
export function averages(logs) {
  const byTeam = new Map();
  for (const g of Object.values(logs?.games ?? {})) {
    const e = {
      at: Date.parse(g.d),
      rows: new Map(g.p.map((r) => [`${norm(r[0])}|${r[1]}`, r])),
      t: new Set(g.t),
    };
    for (const tm of g.tm) (byTeam.get(tm) ?? byTeam.set(tm, []).get(tm)).push(e);
  }
  return (player, team, market, before) => {
    const k = STATS.indexOf(market) + 2;
    const n = norm(player);
    const t = Date.parse(before) - 20 * 3_600_000;
    let [sum, games] = [0, 0];
    for (const g of byTeam.get(team) ?? []) {
      if (!(g.at < t)) continue;
      const row = g.rows.get(`${n}|${team}`);
      if (!row && !g.t.has(n) && !g.t.has(shortName(n))) continue;
      sum += row?.[k] ?? 0;
      games += 1;
    }
    return [games ? sum / games : 0, games];
  };
}

/** Does the rule bet this line's under? */
export const isUnder = (avg, games, line, under) =>
  games >= MIN_GAMES &&
  line > 0 &&
  under != null &&
  under >= WORST_PRICE &&
  (avg - line) / Math.max(1, line) <= -GAP;

/** [wins, losses, pushes, units] of [under price, result] pairs, 1 unit each. */
export function recordOf(bets) {
  const r = [0, 0, 0, 0];
  for (const [o, res] of bets) {
    if (res === "push") r[2] += 1;
    else if (res === "win") {
      r[0] += 1;
      r[3] += o < 0 ? 100 / -o : o / 100;
    } else if (res === "loss") {
      r[1] += 1;
      r[3] -= 1;
    }
  }
  r[3] = Math.round(r[3] * 100) / 100;
  return r;
}
const resultOf = (actual, line) =>
  actual == null ? null : actual < line ? "win" : actual > line ? "loss" : "push";
const round1 = (x) => Math.round(x * 10) / 10;

/** The season's file: replay of the graded closing boards, posted picks and today's slate. */
export function build({ season, logs, graded, upcoming, prev, now = new Date() }) {
  const avg = averages(logs);
  const actual = new Map();
  const picks = [];
  for (const g of graded)
    for (const [player, team, market, line, , under, value] of g.props) {
      if (!MARKETS.has(market)) continue;
      actual.set(`${g.id}|${norm(player)}|${market}`, value);
      const [a, n] = avg(player, team, market, g.date);
      const result = resultOf(value, line);
      if (!result || !isUnder(a, n, line, under)) continue;
      picks.push([
        g.date,
        g.id,
        g.name,
        player,
        team,
        market,
        line,
        under,
        round1(a),
        value,
        result,
      ]);
    }
  picks.sort((x, y) => x[0].localeCompare(y[0]));

  const posted = new Map(
    (prev?.posted ?? []).map((p) => [`${p.id}|${norm(p.player)}|${p.market}`, p]),
  );
  for (const p of posted.values()) p.live = false;
  for (const g of upcoming ?? []) {
    if (!(Date.parse(g.date) > now.getTime())) continue;
    for (const [player, team, market, line, , under] of g.props) {
      if (!MARKETS.has(market)) continue;
      const k = `${g.id}|${norm(player)}|${market}`;
      const [a, n] = avg(player, team, market, g.date);
      const live = isUnder(a, n, line, under);
      const old = posted.get(k);
      if (!live && !old) continue;
      const tag = g.bk?.[`${player}|${market}`] ?? null;
      const b = g.bp?.[`${player}|${market}`];
      posted.set(k, {
        id: g.id,
        date: g.date,
        game: g.name,
        player,
        team,
        market,
        avg: round1(a),
        games: n,
        first: old?.first ?? { at: now.toISOString(), line, under, book: tag },
        line,
        under: under ?? null,
        live,
        best: b?.[2] != null ? [b[2], b[3]] : null,
      });
    }
  }
  // games with results in: a player without one never got on the field (or a ball), so the bet is void
  const over = new Set(graded.filter((g) => g.props.some((r) => r[6] != null)).map((g) => g.id));
  for (const [k, p] of posted) {
    if (p.result) continue;
    if (actual.get(k) == null) {
      const days = (now.getTime() - Date.parse(p.date)) / 86_400_000;
      if (days > (over.has(p.id) ? 0.5 : 5)) p.result = "void";
      continue;
    }
    p.actual = actual.get(k);
    p.result = resultOf(p.actual, p.first.line);
  }
  const list = [...posted.values()].sort(
    (x, y) => x.date.localeCompare(y.date) || x.player.localeCompare(y.player),
  );
  return {
    season,
    updated: now.toISOString(),
    rule: { gap: GAP, minGames: MIN_GAMES, worstPrice: WORST_PRICE },
    record: recordOf(picks.map((p) => [p[7], p[10]])),
    live: recordOf(list.map((p) => [p.first.under, p.result])),
    picks,
    posted: list,
  };
}

/** Every finished FBS game this season not in the logs yet. */
async function refresh(season, logs) {
  const B =
    "https://site.api.espn.com/apis/site/v2/sports/football/college-football/scoreboard?groups=80&limit=400";
  const urls = Array.from(
    { length: 16 },
    (_, i) => `${B}&dates=${season}&seasontype=2&week=${i + 1}`,
  );
  urls.push(`${B}&dates=${season}1210-${Number(season) + 1}0125`);
  const ids = new Set();
  for (const u of urls)
    for (const e of (await get(u))?.events ?? [])
      if (e?.status?.type?.completed && !logs.games[e.id]) ids.add(e.id);
  const todo = [...ids];
  let saved = 0;
  for (let i = 0; i < todo.length; i += 5)
    await Promise.all(
      todo.slice(i, i + 5).map(async (id) => {
        const g = logOf(await get(SUMMARY + id));
        if (!g) return;
        logs.games[id] = g;
        saved += 1;
      }),
    );
  console.log(
    `cfb logs: ${saved} of ${todo.length} new games, ${Object.keys(logs.games).length} in all`,
  );
}

async function main() {
  const dir = join(opt("site", "props-site"), "cfb");
  const season = opt("season", seasonOf(new Date().toISOString()));
  const logDir = opt("logs", dir);
  const name = `logs-${season}.json`;
  const logs = (await readJson(join(logDir, name), null)) ??
    (await readJson(join(dir, name), null)) ?? { season, games: {} };
  if (args.includes("--refresh")) {
    await refresh(season, logs);
    await mkdir(logDir, { recursive: true });
    await writeFile(join(logDir, name), JSON.stringify(logs));
    return;
  }
  const graded = [];
  for (const f of await readdir(join(dir, season)).catch(() => []))
    graded.push(...(await readJson(join(dir, season, f), [])));
  const file = join(dir, `prop-unders-${season}.json`);
  const out = build({
    season,
    logs,
    graded,
    upcoming: await readJson(join(dir, "upcoming.json"), []),
    prev: await readJson(file, null),
  });
  await writeFile(file, JSON.stringify(out));
  const [w, l, , u] = out.record;
  console.log(
    `cfb prop unders ${season}: replay ${w}-${l} (${u}u), ${out.posted.filter((p) => p.live).length} on the slate`,
  );
}

if (process.argv[1]?.endsWith("prop-unders.mjs"))
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
