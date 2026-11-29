#!/usr/bin/env node
// NLL player file for the site, one per season: every player's bio and photo (the league feed's
// data_type=players) with regular-season totals and a game log built from the saved games (export-feed.mjs).
//
//   node scripts/nll/build-players.mjs --dir dst --season 2025
// reads <dir>/seasons/<label>.json, writes <dir>/site/players-<label>.json
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const args = Object.fromEntries(
  process.argv.slice(2).reduce((a, v, i, all) => (v.startsWith("--") ? [...a, [v.slice(2), all[i + 1]]] : a), []),
);
const season = Number(args.season);
const label = `${season}-${String((season + 1) % 100).padStart(2, "0")}`;
const feedId = 200 + (season % 100);
const dir = args.dir ?? "dst";
const H = { "User-Agent": "Mozilla/5.0", Referer: "https://www.nll.com/" };

const { games } = JSON.parse(readFileSync(`${dir}/seasons/${label}.json`, "utf8"));

let bios = {};
try {
  const r = await fetch(`https://nllstatsapp.aordev.com/?data_type=players&season_id=${feedId}`, {
    headers: H,
    signal: AbortSignal.timeout(90_000),
  });
  if (r.ok) bios = (await r.json())?.map ?? {};
} catch (e) {
  console.log("bios unavailable:", String(e).slice(0, 80));
}

const secs = (m) => {
  if (m == null) return 0;
  if (typeof m === "number") return Math.round(m * 60);
  const [a, b] = String(m).split(":").map(Number);
  return (a || 0) * 60 + (b || 0);
};
const K = ["g", "a", "pts", "sog", "lb", "to", "ct", "blk", "pim"];
const players = {};
const logs = {};
for (const g of games) {
  if (!g.home?.code || g.home.score == null) continue;
  for (const p of g.players ?? []) {
    if (!p.team) continue;
    const home = p.team === g.home.code;
    const us = home ? g.home : g.away;
    const them = home ? g.away : g.home;
    const gs = secs(p.min);
    const goalie = p.pos === "G" || gs > 0;
    // a dressed goalie who never went in didn't play
    if (goalie && gs === 0 && !p.sv && !p.ga) continue;
    const row = players[p.id] ?? (players[p.id] = { id: p.id, n: p.name, t: p.team, pos: p.pos, gp: 0, ...Object.fromEntries(K.map((k) => [k, 0])) });
    row.n = p.name ?? row.n;
    row.t = p.team; // last team he played for
    row.pos = p.pos ?? row.pos;
    const po = g.phase === "PO";
    // season totals are the regular season; the game log keeps the playoffs too
    if (!po) row.gp++;
    if (!po) for (const k of K) row[k] += p[k] ?? 0;
    if (goalie && !po) {
      const gk = row.gk ?? (row.gk = { gp: 0, gs: 0, w: 0, l: 0, sv: 0, ga: 0, secs: 0 });
      gk.gp++;
      if (p.dressed === "GT") gk.gs++;
      gk.w += p.w ?? 0;
      gk.l += p.l ?? 0;
      gk.sv += p.sv ?? 0;
      gk.ga += p.ga ?? 0;
      gk.secs += gs;
    }
    (logs[p.id] ??= []).push([
      g.id,
      g.date,
      g.phase === "PO" ? 1 : 0,
      p.team,
      them.code,
      home ? 1 : 0,
      us.score,
      them.score,
      us.q?.length > 4 ? 1 : 0,
      ...K.map((k) => p[k] ?? 0),
      p.sv ?? 0,
      p.ga ?? 0,
      gs,
      p.dressed === "GT" || /^SR/.test(p.dressed ?? "") ? 1 : 0,
    ]);
  }
}
let photos = 0;
for (const [id, b] of Object.entries(bios)) {
  const row = players[id];
  const bio = {
    no: b.jerseyNumber ?? null,
    ht: b.height ?? null,
    wt: b.weight ?? null,
    dob: b.dateOfBirth ?? null,
    img: b.headshot?.sizes?.player_headshot ?? b.headshot?.url ?? null,
    home: b.hometown || null,
    shoots: b.shoots || null,
  };
  if (bio.img) photos++;
  if (row) Object.assign(row, bio);
  // rostered but hasn't played yet
  else players[id] = { id: Number(id), n: b.fullname, t: b.team_code ?? null, pos: b.position ?? null, gp: 0, ...Object.fromEntries(K.map((k) => [k, 0])), ...bio };
}
mkdirSync(`${dir}/site`, { recursive: true });
const out = {
  season: label,
  updated: new Date().toISOString(),
  cols: ["match", "date", "po", "team", "opp", "home", "for", "against", "ot", ...K, "sv", "ga", "secs", "started"],
  players: Object.values(players),
  logs,
};
writeFileSync(`${dir}/site/players-${label}.json`, JSON.stringify(out));
console.log(`${label}: ${out.players.length} players (${Object.keys(logs).length} played, ${photos} photos)`);
