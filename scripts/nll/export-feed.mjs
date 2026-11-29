#!/usr/bin/env node
// Every NLL game from the league's own stats feed (nllstatsapp.aordev.com, what nll.com reads):
// goals by quarter, team stats, each player's line, every goal and every penalty. Writes one compact
// file per season to <out>/seasons/<label>.json for the nll-history branch.
//
//   node scripts/nll/export-feed.mjs --season 2025 --out out
//   node scripts/nll/export-feed.mjs --probe 720098339 --season 2026
import { mkdirSync, writeFileSync } from "node:fs";

const args = Object.fromEntries(
  process.argv.slice(2).reduce((a, v, i, all) => (v.startsWith("--") ? [...a, [v.slice(2), all[i + 1]]] : a), []),
);
const season = Number(args.season); // start year: 2025 = 2025-26
const feedId = 200 + (season % 100); // 2025 -> 225
const label = `${season}-${String((season + 1) % 100).padStart(2, "0")}`;
const B = "https://nllstatsapp.aordev.com/?";
const H = { "User-Agent": "Mozilla/5.0", Referer: "https://www.nll.com/" };

async function get(q, tries = 4) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(B + q, { headers: H, signal: AbortSignal.timeout(60_000) });
      if (r.status === 500) return null; // the feed answers 500 for anything it doesn't have
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    } catch (e) {
      if (i >= tries) throw e;
      await new Promise((s) => setTimeout(s, 2000 * i));
    }
  }
}

const STAT = {
  GOAL: "g", ASSIST_GOAL: "a", POINTS: "pts", PENALTY_MINUTES: "pim", SHOT_ON_GOAL: "sog",
  LOOSE_BALL: "lb", BLOCKED_SHOT: "blk", TURNOVER: "to", TURNOVER_CAUSED: "ct",
  GOALKEEPER_WIN: "w", GOALKEEPER_LOSS: "l", GOAL_ALLOWED: "ga", SAVE: "sv", TIME_ON_FIELD_GK: "min",
  FACEOFF: "fo", FACEOFF_WIN: "fow", POWER_PLAY: "pp", GOAL_POWER_PLAY: "ppg",
};
const statLine = (o) => {
  const out = {};
  for (const [k, v] of Object.entries(o ?? {})) {
    if (k === "team_cell_data" || v == null) continue;
    const val = typeof v === "object" ? (v.value ?? v.valueDisplay) : v;
    if (val == null || val === "-" ) continue;
    out[STAT[k] ?? k.toLowerCase()] = typeof val === "string" && /^\d+(\.\d+)?$/.test(val) ? Number(val) : val;
  }
  return out;
};
const quarters = (b) => {
  if (!b) return null;
  const q = [b.q1, b.q2, b.q3, b.q4].map((x) => (typeof x === "number" ? x : null));
  for (const k of ["ot1", "ot2", "ot3"]) if (typeof b[k] === "number") q.push(b[k]);
  return q;
};
const clock = (s) => (typeof s === "string" ? s.slice(0, 5) : null);
const name = (p) => p?.fullname ?? p?.displayName ?? null;

function compact(m, phase) {
  const d = m.details ?? {};
  const code = { [d.home?.id]: d.home?.code, [d.away?.id]: d.away?.code };
  const roster = m.players ?? {};
  const players = Object.entries(m.stats_players?.player_stats ?? {})
    .map(([pid, s]) => {
      const r = roster[pid] ?? {};
      const line = statLine(s);
      return {
        id: Number(pid),
        name: r.fullname ?? null,
        team: code[r.team_id] ?? null,
        pos: r.positions?.season?.code ?? null,
        dressed: r.positions?.selected?.code ?? null,
        ...line,
      };
    })
    .filter((p) => p.team);
  const goals = Object.entries(m.goals ?? {}).flatMap(([q, list]) =>
    (list ?? []).map((x) => ({
      q: Number(q),
      t: clock(x.remaining_time),
      team: code[x.team_id] ?? null,
      by: name(x.player),
      byId: x.player?.id ?? null,
      ast: (x.assists ?? []).map(name),
      pp: Boolean(x.power_play_goal),
      h: x.current_score?.home ?? null,
      a: x.current_score?.away ?? null,
    })),
  );
  const penalties = Object.entries(m.penalties ?? {}).flatMap(([q, list]) =>
    (list ?? []).map((x) => ({
      q: Number(q),
      t: clock(x.remainingTime),
      team: x.squad?.code ?? null,
      by: name(x.player),
      what: x.penaltyName ?? null,
      min: Number(String(x.displayValue ?? "").match(/\d+/)?.[0] ?? 0) || null,
    })),
  );
  return {
    id: d.id,
    date: d.date?.utcMatchStart ?? null,
    week: d.weekNumber ?? null,
    phase,
    status: d.status?.typeName ?? null,
    venue: d.venue?.name ?? null,
    att: d.attendance ?? null,
    home: { code: d.home?.code, score: d.home?.score?.score ?? null, q: quarters(m.box_score?.home), ...statLine(m.stats_squad?.home) },
    away: { code: d.away?.code, score: d.away?.score?.score ?? null, q: quarters(m.box_score?.away), ...statLine(m.stats_squad?.away) },
    periods: (d.periods ?? []).map((p) => [p.utcPeriodStart ?? null, p.utcPeriodEnd ?? null]),
    players,
    goals,
    penalties,
  };
}

if (args.probe) {
  const m = await get(`data_type=match&season_id=${feedId}&match_id=${args.probe}`);
  console.log(JSON.stringify(compact(m, "REG"), null, 1).slice(0, 6000));
  process.exit(0);
}

const list = [];
for (const phase of ["REG", "PO"]) {
  const weeks = (await get(`data_type=schedule&mode=rest_of_season&phase=${phase}&season_id=${feedId}&week=1`)) ?? [];
  for (const w of Array.isArray(weeks) ? weeks : []) for (const x of w.matches ?? []) list.push({ id: x.id, phase, status: x.status?.typeName });
}
console.log(`${label}: ${list.length} games in the schedule`);
const games = [];
let missing = 0;
const queue = [...list];
await Promise.all(
  Array.from({ length: 4 }, async () => {
    while (queue.length) {
      const g = queue.shift();
      if (!/complete|live/i.test(g.status ?? "")) continue; // not played yet
      const m = await get(`data_type=match&season_id=${feedId}&match_id=${g.id}`).catch(() => null);
      if (!m?.details) { missing++; continue; }
      games.push(compact(m, g.phase));
    }
  }),
);
games.sort((a, b) => String(a.date).localeCompare(String(b.date)));
const out = args.out ?? "out";
mkdirSync(`${out}/seasons`, { recursive: true });
writeFileSync(`${out}/seasons/${label}.json`, JSON.stringify({ season: label, feedId, pulled: new Date().toISOString(), games }));
const withQ = games.filter((g) => g.home.q?.every((x) => x != null)).length;
console.log(`${label}: saved ${games.length} played games (${withQ} with quarters, ${games.reduce((s, g) => s + g.players.length, 0)} player lines), ${missing} missing`);
