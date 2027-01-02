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
 *   posted  those picks; the ones still to play are the slate. `model` is the projection model's view when each was
 *           posted (scripts/cfb/projections): { proj, under: chance of going under, edge: return at that price }
 * and cfb/projection-unders-<season>.json: the model's own unders (receiving and running backs' rushing, tracked
 * without a star) and `board`, every projected player's stats next to the line, for the player pages.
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

/** The model's tracked unders: positions by market, and the return it has to see. */
export const TRACKED = { "Rec yds": ["WR", "RB"], Receptions: ["TE"], "Rush yds": ["RB"] };
export const TRACKED_EDGE = 0.15;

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

/**
 * Chance of finishing under a line, pushes left out, from a projection's spread (`under` in projections/project.py):
 * small counts save the chance of k or fewer, the rest save percentiles.
 */
export function chanceUnder(file, market, dist, line) {
  if (file.small.includes(market)) {
    const at = (k) => (k < 0 ? 0 : k < dist.length ? dist[k] : 1);
    const [lo, hi] = [at(Math.ceil(line) - 1), 1 - at(Math.floor(line))];
    return lo + hi ? lo / (lo + hi) : 0.5;
  }
  if (line < dist[0]) return 0.01;
  if (line >= dist.at(-1)) return 0.99;
  const i = dist.findLastIndex((v) => v <= line);
  const step = dist[i + 1] - dist[i];
  return (
    (file.qs[i] + (step ? ((line - dist[i]) / step) * (file.qs[i + 1] - file.qs[i]) : 0)) / 100
  );
}
/** The number to show: the middle outcome for yards, the average for counts. */
const shown = (file, market, [mean, , , dist]) =>
  / yds$/.test(market) ? dist[file.qs.indexOf(50)] : mean;
const pays = (o) => (o < 0 ? 100 / -o : o / 100);

/** view(gameId, player, market, line, under price) → { proj, under, edge, pos }, or null without a projection. */
export function views(file) {
  const by = new Map((file?.players ?? []).map((p) => [`${p.g}|${norm(p.n)}`, p]));
  return (id, player, market, line, price) => {
    const p = by.get(`${id}|${norm(player)}`);
    const m = p?.m[market];
    if (!m || price == null) return null;
    const under = chanceUnder(file, market, m[3], line);
    const edge = under * (1 + pays(price)) - 1;
    return {
      proj: round1(shown(file, market, m)),
      under: Math.round(under * 1000) / 1000,
      edge: Math.round(edge * 1000) / 1000,
      pos: p.pos,
    };
  };
}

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

/**
 * Picks saved before kickoff at the line and price when each first qualified, then graded at them.
 * look(game, prop row, saved pick) → null (not this rule's market) or { live, extra }.
 */
function post({ prev, graded, upcoming, now, look }) {
  const posted = new Map(
    (prev?.posted ?? []).map((p) => [`${p.id}|${norm(p.player)}|${p.market}`, p]),
  );
  for (const p of posted.values()) p.live = false;
  for (const g of upcoming ?? []) {
    if (!(Date.parse(g.date) > now.getTime())) continue;
    for (const row of g.props) {
      const [player, team, market, line, , under] = row;
      const k = `${g.id}|${norm(player)}|${market}`;
      const old = posted.get(k);
      const seen = look(g, row, old);
      if (!seen || (!seen.live && !old)) continue;
      const tag = g.bk?.[`${player}|${market}`] ?? null;
      const b = g.bp?.[`${player}|${market}`];
      posted.set(k, {
        id: g.id,
        date: g.date,
        game: g.name,
        player,
        team,
        market,
        ...seen.extra,
        first: old?.first ?? { at: now.toISOString(), line, under, book: tag },
        line,
        under: under ?? null,
        live: seen.live,
        best: b?.[2] != null ? [b[2], b[3]] : null,
      });
    }
  }
  const actual = new Map();
  for (const g of graded)
    for (const r of g.props) actual.set(`${g.id}|${norm(r[0])}|${r[2]}`, r[6]);
  // games with results in: a player without one never got on the field (or a ball), so the bet is void
  const over = new Set(graded.filter((g) => g.props.some((r) => r[6] != null)).map((g) => g.id));
  for (const [k, p] of posted) {
    if (p.result) continue;
    if (actual.get(k) == null) {
      const days = (now.getTime() - Date.parse(p.date)) / 86_400_000;
      if (days > (over.has(p.id) ? 0.25 : 5)) p.result = "void";
      continue;
    }
    p.actual = actual.get(k);
    p.result = resultOf(p.actual, p.first.line);
  }
  return [...posted.values()].sort(
    (x, y) => x.date.localeCompare(y.date) || x.player.localeCompare(y.player),
  );
}

/** The model's own unders, tracked without a star, and every projected player next to his lines. */
export function buildTracked({ season, graded, upcoming, prev, projections, now = new Date() }) {
  const view = views(projections);
  const posted = post({
    prev,
    graded,
    upcoming,
    now,
    look: (g, [player, , market, line, , under], old) => {
      if (!TRACKED[market]) return null;
      const v = view(g.id, player, market, line, under);
      const live =
        !!v && TRACKED[market].includes(v.pos) && v.edge >= TRACKED_EDGE && under >= WORST_PRICE;
      return { live, extra: { model: old?.model ?? v } };
    },
  });
  const lines = new Map();
  for (const g of upcoming ?? [])
    for (const [player, , market, line, , under] of g.props)
      lines.set(`${g.id}|${norm(player)}|${market}`, [line, under ?? null]);
  const names = new Map((projections?.games ?? []).map((g) => [g.id, g]));
  const board = {};
  for (const p of projections?.players ?? []) {
    const g = names.get(p.g);
    if (!g) continue;
    board[p.id] = {
      id: p.g,
      game: g.name,
      date: g.date,
      rows: Object.entries(p.m).map(([market, m]) => {
        const [line, under] = lines.get(`${p.g}|${norm(p.n)}|${market}`) ?? [null, null];
        const chance = line == null ? null : chanceUnder(projections, market, m[3], line);
        return [
          market,
          round1(shown(projections, market, m)),
          round1(m[2]),
          line,
          under,
          chance == null ? null : Math.round(chance * 1000) / 1000,
        ];
      }),
    };
  }
  return {
    season,
    updated: now.toISOString(),
    rule: { edge: TRACKED_EDGE, worstPrice: WORST_PRICE },
    live: recordOf(posted.map((p) => [p.first.under, p.result])),
    posted,
    board,
  };
}

/** The season's file: replay of the graded closing boards, posted picks and today's slate. */
export function build({ season, logs, graded, upcoming, prev, projections, now = new Date() }) {
  const avg = averages(logs);
  const view = views(projections);
  const picks = [];
  for (const g of graded)
    for (const [player, team, market, line, , under, value] of g.props) {
      if (!MARKETS.has(market)) continue;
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

  const list = post({
    prev,
    graded,
    upcoming,
    now,
    look: (g, [player, team, market, line, , under], old) => {
      if (!MARKETS.has(market)) return null;
      const [a, n] = avg(player, team, market, g.date);
      const first = old?.first ?? { line, under };
      const model = old?.model ?? view(g.id, player, market, first.line, first.under);
      return {
        live: isUnder(a, n, line, under),
        extra: { avg: round1(a), games: n, ...(model ? { model } : {}) },
      };
    },
  });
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
  // bowls and the playoff, a day at a time: the one long date range stopped returning them (none were logged
  // from December 13 to January 1, 2027)
  const last = Math.min(Date.now(), Date.UTC(Number(season) + 1, 0, 26));
  for (let t = Date.UTC(Number(season), 11, 10); t <= last; t += 86_400_000)
    urls.push(`${B}&dates=${new Date(t).toISOString().slice(0, 10).replace(/-/g, "")}`);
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
  const upcoming = await readJson(join(dir, "upcoming.json"), []);
  const projections = await readJson(join(dir, "projections.json"), null);
  const base = { season, graded, upcoming, projections };
  const out = build({ ...base, logs, prev: await readJson(file, null) });
  await writeFile(file, JSON.stringify(out));
  const file2 = join(dir, `projection-unders-${season}.json`);
  const mine = buildTracked({ ...base, prev: await readJson(file2, null) });
  await writeFile(file2, JSON.stringify(mine));
  console.log(
    `cfb model unders: ${mine.posted.filter((p) => p.live).length} on the slate, ${Object.keys(mine.board).length} players projected`,
  );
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
