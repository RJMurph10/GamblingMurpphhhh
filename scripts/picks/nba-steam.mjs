#!/usr/bin/env node
/**
 * NBA "line steam" watch list: on game day, when one book's spread is a point or more off the other books,
 * back the side that book is leaning to, at the best number the other books still offer. The book that's
 * out of line is usually the first to move (news), not the stale one.
 *
 * Research (Dec 14, 2026; claude/nba-model-review-2026-12.md): our saved per-book pulls, Nov 11 – Dec 14,
 * first flag within 8 hours of tip 29-14 (+11.9u); taking the stray book's own number instead lost (18-32).
 * One month only: a watch list, not a ★, until it holds up live.
 *
 *   node scripts/picks/nba-steam.mjs --picks <props-site picks dir> --alerts <out.json> <snapshot.json ...>
 *   node scripts/picks/nba-steam.mjs --send <alerts.json>      (NTFY_TOPIC: phone alert, after the push)
 *
 * Snapshots: The Rundown / SportsGameOdds pulls ({ at, games: [{ home, away, commence, books: [{ key,
 * spread: [home line, home price, away price] }] }] }). Picks go into <picks>/nba/<ET day>.json with the
 * model's picks (id <ESPN id>-steam, tag "steam"), so scripts/picks/grade-picks.mjs grades them.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

/** A book this far (points) off the other books' median spread. */
export const STEAM_GAP = 1;
/** Only on game day: flags earlier than this before tip were about break-even. */
export const STEAM_HOURS = 8;
/** The books a pick can be bet at (and that count toward the consensus). */
export const BOOKS = {
  draftkings: "DraftKings",
  fanduel: "FanDuel",
  betmgm: "BetMGM",
  caesars: "Caesars",
  williamhill: "Caesars",
  espnbet: "theScore Bet",
  thescorebet: "theScore Bet",
  hardrockbet: "Hard Rock",
  fanatics: "Fanatics",
  bet365: "bet365",
  betrivers: "BetRivers",
  pointsbet: "PointsBet",
  unibet: "Unibet",
  bovada: "Bovada",
};

const pay = (p) => (p > 0 ? p / 100 : 100 / -p);
const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const signed = (n) => (n === 0 ? "PK" : n > 0 ? `+${n}` : String(n));

/**
 * The steam flag for one game's books, or null: the book furthest off the others' median (by STEAM_GAP or
 * more), the side it leans to, and the best number for that side among the other books.
 */
export function steamFlag(books) {
  const bk = (books ?? []).filter(
    (b) => BOOKS[b.key] && Array.isArray(b.spread) && b.spread[0] != null,
  );
  // one row per book (Caesars and William Hill are the same book)
  const seen = new Set();
  const rows = bk.filter((b) => !seen.has(BOOKS[b.key]) && seen.add(BOOKS[b.key]));
  if (rows.length < 4) return null;
  let top = null;
  for (const b of rows) {
    const others = rows.filter((x) => x !== b);
    const gap = b.spread[0] - median(others.map((x) => x.spread[0]));
    if (Math.abs(gap) >= STEAM_GAP && (!top || Math.abs(gap) > Math.abs(top.gap)))
      top = { b, gap, others };
  }
  if (!top) return null;
  // the stray book gives the home team more points (gap > 0): it rates the road team higher
  const side = top.gap > 0 ? "away" : "home";
  const priced = top.others.filter((x) => x.spread[side === "home" ? 1 : 2] != null);
  if (!priced.length) return null;
  const best = priced.reduce((a, x) => {
    const [la, lx] = [a.spread[0], x.spread[0]];
    const pa = pay(a.spread[side === "home" ? 1 : 2]);
    const px = pay(x.spread[side === "home" ? 1 : 2]);
    // home wants the biggest home number, away the smallest; then the better price
    if (lx !== la) return side === "home" ? (lx > la ? x : a) : lx < la ? x : a;
    return px > pa ? x : a;
  });
  return {
    side,
    line: best.spread[0],
    price: best.spread[side === "home" ? 1 : 2],
    book: BOOKS[best.key],
    stray: BOOKS[top.b.key],
    strayLine: top.b.spread[0],
    consensus: median(top.others.map((x) => x.spread[0])),
    gap: Math.round(Math.abs(top.gap) * 10) / 10,
  };
}

const NICK = (name) =>
  String(name ?? "")
    .trim()
    .split(/\s+/)
    .pop()
    .toLowerCase();
const sameTeam = (a, b) => NICK(a) === NICK(b) || (NICK(a) === "blazers" && NICK(b) === "blazers");
const etDay = (iso) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/New_York" });

/** ESPN's NBA games for one ET day: { id, date, home: { name, abbr }, away }. */
async function espnDay(day) {
  const url = `https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?dates=${day.replace(/-/g, "")}`;
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
      if (r.ok) {
        const j = await r.json();
        return (j.events ?? []).map((e) => {
          const c = e.competitions?.[0]?.competitors ?? [];
          const t = (h) => c.find((x) => x.homeAway === h)?.team ?? {};
          return {
            id: e.id,
            date: e.date,
            home: { name: t("home").displayName, abbr: t("home").abbreviation },
            away: { name: t("away").displayName, abbr: t("away").abbreviation },
          };
        });
      }
    } catch {
      // retry
    }
    await new Promise((res) => setTimeout(res, 1000 * (i + 1)));
  }
  return [];
}

async function track(picksDir, alertsFile, snapFiles) {
  const games = [];
  for (const f of snapFiles) {
    const snap = JSON.parse(await readFile(f, "utf8"));
    const at = Date.parse(snap.at ?? "") || Date.now();
    for (const g of snap.games ?? []) games.push({ at, g });
  }
  const espn = new Map();
  const fresh = [];
  const stamp = new Date().toISOString();
  const byDay = new Map();
  for (const { at, g } of games) {
    const hours = (Date.parse(g.commence) - at) / 3_600_000;
    if (!(hours > 0)) continue;
    const day = etDay(g.commence);
    if (!espn.has(day)) espn.set(day, await espnDay(day));
    const e = espn
      .get(day)
      .find((x) => sameTeam(x.home.name, g.home) && sameTeam(x.away.name, g.away));
    if (!e) continue;
    const file = join(picksDir, "nba", `${day}.json`);
    if (!byDay.has(file)) {
      let data = { day, picks: [] };
      try {
        data = JSON.parse(await readFile(file, "utf8"));
      } catch {
        // no picks yet that day
      }
      byDay.set(file, data);
    }
    const data = byDay.get(file);
    const id = `${e.id}-steam`;
    const old = data.picks.find((p) => p.id === id);
    const bk = (g.books ?? []).filter((b) => BOOKS[b.key] && b.spread?.[0] != null);
    const consensus = bk.length ? median(bk.map((b) => b.spread[0])) : null;
    if (old) {
      // a pick keeps the number it went out at; track where the market is now
      if (consensus != null) {
        old.latest = consensus;
        old.latestAt = stamp;
      }
      continue;
    }
    if (hours > STEAM_HOURS) continue;
    const f = steamFlag(g.books);
    if (!f) continue;
    const team = f.side === "home" ? e.home.abbr : e.away.abbr;
    const num = f.side === "home" ? f.line : -f.line;
    const p = {
      id,
      game: `${e.away.abbr} @ ${e.home.abbr}`,
      tip: e.date,
      market: "spread",
      pick: `${team} ${signed(num)}`,
      line: f.line,
      open: null,
      model: null,
      edge: f.gap,
      best: false,
      tag: "steam",
      note: `${f.stray} has ${e.home.abbr} ${signed(f.strayLine)}, the other books ${signed(f.consensus)}: ${team} ${signed(num)} ${f.price > 0 ? "+" : ""}${f.price} at ${f.book}`,
      price: f.price,
      book: f.book,
      firstSeen: stamp,
      latest: consensus,
      latestAt: stamp,
      alerted: false,
    };
    data.picks.push(p);
    fresh.push(p);
  }
  for (const [file, data] of byDay) {
    data.picks.sort((a, b) => a.tip.localeCompare(b.tip) || a.id.localeCompare(b.id));
    data.updated = stamp;
    await mkdir(join(picksDir, "nba"), { recursive: true });
    await writeFile(file, JSON.stringify(data, null, 1));
  }
  console.log(`steam: ${games.length} games checked, ${fresh.length} new`);
  for (const p of fresh) console.log(`  ${p.game}: ${p.pick} (${p.note})`);
  if (alertsFile) await writeFile(alertsFile, JSON.stringify(fresh));
}

async function send(file) {
  const topic = process.env.NTFY_TOPIC ?? "";
  let fresh = [];
  try {
    fresh = JSON.parse(await readFile(file, "utf8"));
  } catch {
    return;
  }
  if (!fresh.length) return;
  if (!topic) return console.log("NTFY_TOPIC not set: no phone alert");
  const tipCt = (iso) =>
    new Date(iso).toLocaleTimeString("en-US", {
      timeZone: "America/Chicago",
      hour: "numeric",
      minute: "2-digit",
    });
  const body = fresh
    .map(
      (p) =>
        `${p.game} ${tipCt(p.tip)} CT: ${p.pick} ${p.price > 0 ? "+" : ""}${p.price} at ${p.book}`,
    )
    .join("\n");
  const res = await fetch(`https://ntfy.sh/${encodeURIComponent(topic)}`, {
    method: "POST",
    headers: { Title: "NBA line steam (watch list)", Tags: "basketball" },
    body,
  });
  console.log(`ntfy: ${res.status}`);
}

async function main() {
  const args = process.argv.slice(2);
  const opt = (k) => {
    const i = args.indexOf(k);
    if (i < 0) return null;
    const v = args[i + 1];
    args.splice(i, 2);
    return v;
  };
  const sendFile = opt("--send");
  if (sendFile) return send(sendFile);
  const picks = opt("--picks") ?? "picks";
  const alerts = opt("--alerts");
  await track(picks, alerts, args);
}

if (import.meta.url === `file://${process.argv[1]}`)
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
