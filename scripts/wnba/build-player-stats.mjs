#!/usr/bin/env node
/**
 * One WNBA season's per-game player averages, built from ESPN's box scores of every finished
 * regular-season game (the stats feed the team pages used came back empty for the WNBA).
 *
 *   node scripts/wnba/build-player-stats.mjs --season 2026 --out props-site/wnba/players
 *
 * Writes <out>/<season>.json: { season, games, players: WnbaPlayerAvg[] }, one row per player per team
 * (a player traded mid-season has a row with each club). All-Star games and the Commissioner's Cup
 * final are left out; only clubs with 20+ games are kept.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { boxFrom } from "../line-history/prop-grading.mjs";

const args = process.argv.slice(2);
const opt = (n, d) => {
  const i = args.indexOf(`--${n}`);
  return i >= 0 ? args[i + 1] : d;
};
const SEASON = Number(opt("season", String(new Date().getUTCFullYear())));
const OUT = opt("out", "props-site/wnba/players");
const SITE = "https://site.api.espn.com/apis/site/v2/sports/basketball/wnba";
const DAY = 86_400_000;

let requests = 0;
async function get(url) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    requests += 1;
    try {
      const res = await fetch(url, { headers: { "user-agent": "Mozilla/5.0" } });
      if (res.ok) return await res.json();
      if (res.status === 404) return null;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, attempt * 1500));
  }
  return null;
}

const made = (v) => {
  const [m, a] = String(v ?? "")
    .split("-")
    .map(Number);
  return Number.isFinite(m) && Number.isFinite(a) ? [m, a] : [0, 0];
};
const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

/** Commissioner's Cup finals ESPN didn't label as one (2021) or labeled with a curly apostrophe (2023). */
const CUP_FINALS = new Set(["401353913", "401507376"]);

/** Not a game that counts toward season stats: All-Star, or the Commissioner's Cup final. */
export function skipGame(ev) {
  if (CUP_FINALS.has(String(ev?.id))) return true;
  const notes = (ev?.competitions?.[0]?.notes ?? []).map((x) => x?.headline ?? "").join(" ");
  if (/all-star/i.test(`${ev?.name ?? ""} ${notes}`)) return true;
  if (/commissioner.?s cup/i.test(notes) && /final|championship/i.test(notes)) return true;
  return Number(ev?.season?.type ?? 2) !== 2;
}

/** Adds one game's box score into the season totals, keyed "athlete|team id". */
export function addBox(totals, box, teamIds) {
  for (const [id, row] of Object.entries(box)) {
    if (row.dnp) continue;
    const s = row.s ?? {};
    const min = n(s.MIN);
    if (!min) continue;
    const teamId = teamIds[row.tm] ?? "";
    const k = `${id}|${teamId}`;
    const t = (totals[k] ??= {
      id,
      name: row.n,
      teamId,
      teamAbbr: row.tm,
      position: row.pos ?? "",
      gp: 0,
      min: 0,
      pts: 0,
      reb: 0,
      ast: 0,
      stl: 0,
      blk: 0,
      tov: 0,
      fg: [0, 0],
      fg3: [0, 0],
      ft: [0, 0],
    });
    t.gp += 1;
    t.min += min;
    t.pts += n(s.PTS);
    t.reb += n(s.REB);
    t.ast += n(s.AST);
    t.stl += n(s.STL);
    t.blk += n(s.BLK);
    t.tov += n(s.TO);
    for (const [key, label] of [
      ["fg", "FG"],
      ["fg3", "3PT"],
      ["ft", "FT"],
    ]) {
      const [m, a] = made(s[label]);
      t[key][0] += m;
      t[key][1] += a;
    }
  }
}

/** Season totals → per-game averages in the site's WnbaPlayerAvg shape. */
export function averages(totals) {
  const r1 = (v) => Math.round(v * 10) / 10;
  const pct = ([m, a]) => (a ? Math.round((m / a) * 1000) / 1000 : null);
  return Object.values(totals)
    .map((t) => ({
      id: t.id,
      name: t.name,
      teamId: t.teamId,
      teamAbbr: t.teamAbbr,
      position: t.position,
      gp: t.gp,
      min: r1(t.min / t.gp),
      pts: r1(t.pts / t.gp),
      reb: r1(t.reb / t.gp),
      ast: r1(t.ast / t.gp),
      stl: r1(t.stl / t.gp),
      blk: r1(t.blk / t.gp),
      tov: r1(t.tov / t.gp),
      fgPct: pct(t.fg),
      fg3Pct: pct(t.fg3),
      ftPct: pct(t.ft),
    }))
    .sort((a, b) => b.pts - a.pts);
}

async function main() {
  const totals = {};
  const teamGames = {};
  let games = 0;
  const start = Date.parse(`${SEASON}-05-01T12:00:00Z`);
  const end = Math.min(Date.parse(`${SEASON}-10-31T12:00:00Z`), Date.now());
  for (let t = start; t <= end; t += DAY) {
    const day = new Date(t).toISOString().slice(0, 10).replace(/-/g, "");
    const sb = await get(`${SITE}/scoreboard?dates=${day}&limit=100`);
    const events = (sb?.events ?? []).filter(
      (e) => e?.competitions?.[0]?.status?.type?.completed && !skipGame(e),
    );
    for (let i = 0; i < events.length; i += 4)
      await Promise.all(
        events.slice(i, i + 4).map(async (ev) => {
          const summary = await get(`${SITE}/summary?event=${ev.id}`);
          if (!summary) return;
          const teamIds = {};
          for (const c of ev.competitions[0].competitors ?? []) {
            const abbr = c?.team?.abbreviation;
            if (!abbr) continue;
            teamIds[abbr] = String(c.team.id);
            teamGames[c.team.id] = (teamGames[c.team.id] ?? 0) + 1;
          }
          addBox(totals, boxFrom(summary, "wnba"), teamIds);
          games += 1;
        }),
      );
  }
  // clubs only: All-Star sides and exhibition opponents play a game or two
  for (const k of Object.keys(totals))
    if ((teamGames[totals[k].teamId] ?? 0) < 20) delete totals[k];
  const players = averages(totals);
  await mkdir(OUT, { recursive: true });
  await writeFile(join(OUT, `${SEASON}.json`), JSON.stringify({ season: SEASON, games, players }));
  console.log(
    `wnba ${SEASON}: ${games} games, ${players.length} player rows, ${requests} requests`,
  );
}

if (process.argv[1]?.endsWith("build-player-stats.mjs"))
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
