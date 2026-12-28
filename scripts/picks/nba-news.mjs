#!/usr/bin/env node
/**
 * NBA injury news watch: when a 20+ point scorer is newly ruled out, note DraftKings' spread and total at that
 * moment and log two tracked picks (no star): the other team at that spread, and the under at that total. Each
 * keeps the number it was logged at and is graded with the model's picks, closing line included, so the season
 * shows whether being early on news pays.
 *
 * Fixed before the first pick (December 28, 2026), not to be tuned on the results:
 *   - the star has played 60%+ of his team's last 15 games (the lines already know about long absences),
 *   - his team's next game is within 36 hours and hasn't started,
 *   - one spread and one total a game, on the first star ruled out.
 * Why: research/nba (claude/nba-winner-model.md): knowing who plays was worth +10.8% against the opener, part of it
 * hindsight; the total closes only about half of a star's absence (star-absence.ts).
 *
 *   node scripts/picks/nba-news.mjs <props-site dir> [--alerts file]
 *   node scripts/picks/nba-news.mjs --send <file>         (NTFY_TOPIC: phone alert, after the push)
 *   → nba/news-<season>.json { updated, status: { id: status }, events }, picks/nba/<ET day>.json
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const API = "https://site.api.espn.com/apis/site/v2/sports/basketball/nba";
const HOURS = 36;
const MAX_MISSED = 0.4;

const read = (f, d) =>
  readFile(f, "utf8").then(
    (t) => JSON.parse(t),
    () => d,
  );
async function get(url) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(15_000) });
      if (r.ok) return await r.json();
    } catch {
      // retry
    }
    await new Promise((res) => setTimeout(res, 1000 * (i + 1)));
  }
  return null;
}
export const isOut = (status) => /^out|suspen/i.test(status ?? "");
const signed = (n) => (n > 0 ? `+${n}` : n === 0 ? "PK" : String(n));
const etDay = (iso) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/New_York" });

/** Stars newly ruled out: watched before as not out, playing regularly, with a game soon. */
export function newlyOut(stars, before, now) {
  const out = [];
  for (const [team, list] of Object.entries(stars))
    for (const p of list) {
      const was = before[p.id];
      if (was === undefined || isOut(was) || !isOut(now[p.id]) || p.missed > MAX_MISSED) continue;
      out.push({ team, ...p, from: was, to: now[p.id] });
    }
  return out.sort((a, b) => b.ppg - a.ppg);
}

/** The two tracked picks for a star ruled out of a game. `spread` is the home team's number. */
export function newsPicks(g, star, stamp) {
  const home = star.team === g.home;
  const base = {
    game: `${g.away} @ ${g.home}`,
    tip: g.date,
    model: null,
    edge: null,
    best: false,
    tag: "news",
    note: `${star.name} (${Math.round(star.ppg)} a game) ruled out`,
    firstSeen: stamp,
    latestAt: stamp,
    alerted: false,
  };
  const out = [];
  if (g.spread != null)
    out.push({
      ...base,
      id: `${g.id}-news`,
      market: "spread",
      pick: `${home ? g.away : g.home} ${signed(home ? -g.spread : g.spread)}`,
      line: g.spread,
      open: g.spreadOpen ?? null,
      latest: g.spread,
    });
  if (g.total != null)
    out.push({
      ...base,
      id: `${g.id}-news-total`,
      market: "total",
      pick: `Under ${g.total}`,
      line: g.total,
      open: g.totalOpen ?? null,
      latest: g.total,
    });
  return out;
}

const num = (v) => {
  const n = Number(String(v ?? "").replace(/^[ou]/i, ""));
  return v == null || v === "" || !Number.isFinite(n) ? null : n;
};
export function gameOf(e) {
  const c = e.competitions?.[0];
  const t = (h) => c?.competitors?.find((x) => x.homeAway === h)?.team?.abbreviation;
  if (!t("home") || !t("away")) return null;
  const o = (c.odds ?? []).find((x) => /draft/i.test(x?.provider?.name ?? "")) ?? c.odds?.[0];
  return {
    id: String(e.id),
    date: e.date,
    home: t("home"),
    away: t("away"),
    pre: c.status?.type?.state === "pre",
    spread: typeof o?.spread === "number" ? o.spread : null,
    total: typeof o?.overUnder === "number" ? o.overUnder : null,
    spreadOpen: num(o?.pointSpread?.home?.open?.line),
    totalOpen: num(o?.total?.over?.open?.line),
  };
}

async function main() {
  const site = process.argv[2];
  const alerts = process.argv.includes("--alerts")
    ? process.argv[process.argv.indexOf("--alerts") + 1]
    : null;
  const now = Date.now();
  const stamp = new Date(now).toISOString();
  const d = new Date(now);
  const end = d.getUTCMonth() >= 8 ? d.getUTCFullYear() + 1 : d.getUTCFullYear();
  const season = `${end - 1}-${String(end).slice(2)}`;
  const file = join(site, "nba", `news-${season}.json`);
  const stars = (await read(join(site, "nba", `stars-${season}.json`), null))?.teams;
  const inj = await get(`${API}/injuries`);
  if (!stars || !inj?.injuries) return console.log("nba news: no star list or injury report");
  const status = {};
  for (const t of inj.injuries)
    for (const i of t.injuries ?? []) {
      const a = i.athlete ?? {};
      const id =
        a.id ??
        String(a.uid ?? "").match(/a:(\d+)/)?.[1] ??
        (a.links ?? []).map((l) => String(l.href ?? "").match(/\/id\/(\d+)/)?.[1]).find(Boolean);
      if (id) status[String(id)] = String(i.status ?? "");
    }
  const old = await read(file, { status: {}, events: [] });
  const watched = {};
  for (const list of Object.values(stars))
    for (const p of list) watched[p.id] = status[p.id] ?? "Active";
  const fresh = newlyOut(stars, old.status, watched);
  const games = [];
  for (const add of [0, 1]) {
    const day = etDay(now + add * 86_400_000);
    const sb = await get(`${API}/scoreboard?dates=${day.replace(/-/g, "")}`);
    games.push(...(sb?.events ?? []).map(gameOf).filter(Boolean));
  }
  const soon = games
    .filter(
      (g) => g.pre && Date.parse(g.date) > now && Date.parse(g.date) - now < HOURS * 3_600_000,
    )
    .sort((a, b) => a.date.localeCompare(b.date));
  const byDay = new Map();
  const load = async (day) => {
    if (!byDay.has(day))
      byDay.set(day, await read(join(site, "picks", "nba", `${day}.json`), { day, picks: [] }));
    return byDay.get(day);
  };
  const sent = [];
  let changed = JSON.stringify(old.status) !== JSON.stringify(watched);
  // follow the line on the picks already logged
  for (const g of soon) {
    const data = await load(etDay(g.date));
    for (const p of data.picks) {
      if (p.tag !== "news" || !p.id.startsWith(`${g.id}-`)) continue;
      const line = p.market === "total" ? g.total : g.spread;
      if (line == null || line === p.latest) continue;
      Object.assign(p, { latest: line, latestAt: stamp });
      data.touched = true;
    }
  }
  for (const s of fresh) {
    const g = soon.find((x) => x.home === s.team || x.away === s.team);
    old.events.push({
      at: stamp,
      id: s.id,
      name: s.name,
      team: s.team,
      ppg: s.ppg,
      from: s.from,
      to: s.to,
      game: g ? { id: g.id, spread: g.spread, total: g.total } : null,
    });
    if (!g) continue;
    const data = await load(etDay(g.date));
    for (const p of newsPicks(g, s, stamp)) {
      if (data.picks.some((x) => x.id === p.id)) continue;
      data.picks.push(p);
      data.touched = true;
      sent.push(p);
    }
  }
  for (const [day, data] of byDay) {
    if (!data.touched) continue;
    delete data.touched;
    changed = true;
    data.updated = stamp;
    data.picks.sort((a, b) => a.tip.localeCompare(b.tip) || a.id.localeCompare(b.id));
    await mkdir(join(site, "picks", "nba"), { recursive: true });
    await writeFile(join(site, "picks", "nba", `${day}.json`), JSON.stringify(data, null, 1));
  }
  if (changed)
    await writeFile(
      file,
      JSON.stringify({ updated: stamp, status: watched, events: old.events.slice(-300) }),
    );
  if (alerts) await writeFile(alerts, JSON.stringify(sent));
  console.log(
    `nba news: ${Object.keys(watched).length} stars watched, ${fresh.length} newly out, ${sent.length} picks`,
  );
}

async function send(file) {
  const picks = await read(file, []);
  const topic = process.env.NTFY_TOPIC ?? "";
  if (!picks.length || !topic) return;
  const r = await fetch(`https://ntfy.sh/${encodeURIComponent(topic)}`, {
    method: "POST",
    headers: { Title: "NBA injury news (tracked, no star)", Tags: "basketball" },
    body: picks.map((p) => `${p.game}: ${p.note}. ${p.pick}`).join("\n"),
  });
  console.log(`ntfy: ${r.status}`);
}

if (process.argv[1]?.endsWith("nba-news.mjs"))
  (process.argv[2] === "--send" ? send(process.argv[3]) : main()).catch((e) => {
    console.error(e);
    process.exit(1);
  });
