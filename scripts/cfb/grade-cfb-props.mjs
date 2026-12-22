#!/usr/bin/env node
/**
 * College football player props with results: grades each saved closing board (props-site
 * cfb/closed/<ESPN id>.json, built from the SportsGameOdds pulls) from ESPN's free box score, in the shape
 * every other league's prop history uses:
 *   <out>/<season>/<ET day>.json  [{ id, date, name, away, home, props: [[player, team, market, line, over,
 *                                 under, actual]], bk? }]
 *   <out>/index.json              { seasons: { "2026": [days] } }
 * A game is fetched once; games already graded are kept. Actual is null (ungraded, never guessed) when the
 * player isn't in the box score, unless the play-by-play has a pass thrown to him: then his number is 0
 * (a receiver targeted without a catch isn't in ESPN's box score). Overs would look too good otherwise.
 *
 *   node scripts/cfb/grade-cfb-props.mjs --site props-site --out out/cfb [--max 600]
 */
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { boxFrom, statsByLabel } from "../line-history/prop-grading.mjs";
import { gameEvents } from "../line-history/prop-markets.mjs";

const args = process.argv.slice(2);
const opt = (n, d) => {
  const i = args.indexOf(`--${n}`);
  return i >= 0 ? args[i + 1] : d;
};
export const SUMMARY =
  "https://site.api.espn.com/apis/site/v2/sports/football/college-football/summary?event=";
const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  Accept: "application/json",
};
// college box scores have the NFL's columns; the NFL list also covers the longest plays and kickers
const STATS = statsByLabel("nfl");
/** Markets where a player who was on the field but isn't in the box score had 0. */
const ZERO = new Set([
  "Rec yds",
  "Receptions",
  "Longest rec",
  "Rush yds",
  "Carries",
  "Longest rush",
  "Rush+Rec yds",
]);

export const readJson = (f, d) =>
  readFile(f, "utf8").then(
    (t) => JSON.parse(t),
    () => d,
  );
export const etDay = (iso) => new Date(Date.parse(iso) - 5 * 3_600_000).toISOString().slice(0, 10);
/** January and February games belong to the season that started the year before. */
export const seasonOf = (iso) => {
  const d = new Date(Date.parse(iso) - 5 * 3_600_000);
  return String(d.getUTCFullYear() - (d.getUTCMonth() < 6 ? 1 : 0));
};

export const norm = (s) =>
  String(s)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[.'’-]/g, "")
    .replace(/\b(jr|sr|ii|iii|iv|v)\b/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** The athlete id of the only box-score player this row can be: same name (on his team when it's saved). */
export function playerId(name, team, box) {
  const n = norm(name);
  const all = Object.entries(box).filter(([, p]) => !team || p.tm === team);
  const same = all.filter(([, p]) => norm(p.n) === n);
  if (same.length) return same.length === 1 ? same[0][0] : null;
  const key = (x) => `${x[0]} ${x.split(" ").slice(1).join(" ")}`;
  const near = all.filter(([, p]) => key(norm(p.n)) === key(n));
  return near.length === 1 ? near[0][0] : null;
}

/** "Deion Burks" as college play text writes it, once normalized: "#4 D.Burks" → "dburks". */
export const shortName = (n) => `${n[0] ?? ""}${n.split(" ").slice(1).join(" ")}`;

/** Everyone thrown to on an incompletion, normalized ("dburks", or the full name where the text has it). */
export function targets(summary) {
  const out = new Set();
  for (const d of [...(summary?.drives?.previous ?? []), summary?.drives?.current])
    for (const p of d?.plays ?? []) {
      const m = /incomplete\b.*? to (?:#\d+ )?([^#(]+)/.exec(p?.text ?? "");
      if (!m) continue;
      const who = norm(
        m[1]
          .replace(/, (Jr|Sr)/, " $1")
          .split(/ thrown to | broken up | QB hurried|, (?!Jr|Sr)|\.$/)[0],
      );
      if (who) out.add(who);
    }
  return out;
}

/** A board graded from the ESPN summary of its game, or null while the game isn't final. */
export function gradeGame(board, summary) {
  const comp = summary?.header?.competitions?.[0];
  if (!comp?.status?.type?.completed || !summary?.boxscore?.players?.length) return null;
  const team = (side) => {
    const c = (comp.competitors ?? []).find((x) => x.homeAway === side);
    const s = Number(c?.score);
    return { ...board[side], score: Number.isFinite(s) ? s : null };
  };
  const box = boxFrom(summary, "cfb");
  const g = { box, ev: gameEvents(summary, "cfb", box) };
  const thrownTo = targets(summary);
  const props = board.props.map(([player, tm, market, line, over, under]) => {
    const a = playerId(player, tm, box);
    const n = norm(player);
    const on = !a && n.includes(" ") && (thrownTo.has(n) || thrownTo.has(shortName(n)));
    const fn = STATS.get(market);
    const v = a && fn ? fn(box[a].s, { a, g }) : on && ZERO.has(market) ? 0 : null;
    return [player, tm || box[a]?.tm || "", market, line, over, under, v ?? null];
  });
  return {
    id: board.id,
    date: board.date,
    name: board.name,
    away: team("away"),
    home: team("home"),
    props,
    ...(board.bk ? { bk: board.bk } : {}),
  };
}

export async function get(url, tries = 3) {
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
  const site = join(opt("site", "props-site"), "cfb");
  const out = opt("out", site);
  const days = new Map(); // "2026/2026-11-01" → games
  const done = new Set();
  for (const s of (await readdir(site)).filter((x) => /^\d{4}$/.test(x)))
    for (const f of await readdir(join(site, s))) {
      const games = await readJson(join(site, s, f), []);
      days.set(`${s}/${f.slice(0, 10)}`, games);
      for (const g of games) done.add(g.id);
    }
  const boards = [];
  for (const f of await readdir(join(site, "closed")).catch(() => [])) {
    if (!f.endsWith(".json") || done.has(f.slice(0, -5))) continue;
    const b = await readJson(join(site, "closed", f), null);
    // a game takes about three and a half hours
    if (b?.props?.length && Date.parse(b.date) < Date.now() - 3 * 3_600_000) boards.push(b);
  }
  let [games, props, open] = [0, 0, 0];
  const todo = boards.slice(0, Number(opt("max", 600)));
  for (let i = 0; i < todo.length; i += 4)
    await Promise.all(
      todo.slice(i, i + 4).map(async (b) => {
        const g = gradeGame(b, await get(SUMMARY + b.id));
        if (!g) return console.log(`not final or no box score: ${b.name} ${b.date} (${b.id})`);
        const k = `${seasonOf(b.date)}/${etDay(b.date)}`;
        (days.get(k) ?? days.set(k, []).get(k)).push(g);
        games += 1;
        props += g.props.length;
        open += g.props.filter((p) => p[6] == null).length;
      }),
    );
  const seasons = {};
  for (const [k, list] of [...days].sort(([a], [b]) => a.localeCompare(b))) {
    const [s, day] = k.split("/");
    (seasons[s] ??= []).push(day);
    await mkdir(join(out, s), { recursive: true });
    list.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
    await writeFile(join(out, k + ".json"), JSON.stringify(list));
  }
  await mkdir(out, { recursive: true });
  await writeFile(join(out, "index.json"), JSON.stringify({ seasons }));
  console.log(`graded ${games} of ${todo.length} new games: ${props} props, ${open} left ungraded`);
}

if (process.argv[1]?.endsWith("grade-cfb-props.mjs"))
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
