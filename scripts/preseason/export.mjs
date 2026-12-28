#!/usr/bin/env node
/**
 * Exhibition games only (NFL, NBA, NHL and WNBA preseason, MLB spring training, NBA Summer League), kept
 * apart from the regular season: every finished game with its game lines, every book's player props, box
 * score, starters and score by quarter / period / inning. ESPN's free feeds only, no odds credits. Runs in
 * GitHub Actions (.github/workflows/preseason-history.yml), which saves to the `preseason-history` branch.
 *
 *   node scripts/preseason/export.mjs --league nfl --years 2022,2023 --out out
 *     → out/<league>/<year>.jsonl.gz, one game per line:
 *       { id, comp, date, year, type, name, note, teams: [{ id, abbr, name, homeAway, score, ls }],
 *         lines: [ESPN odds per book], props: { bookId: { name, rows } }, box, starters }
 *     In-game ("Live") books are dropped. Prop rows: see compactProp in line-history/snapshot.mjs.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { boxFrom } from "../line-history/prop-grading.mjs";
import { compactProp } from "../line-history/snapshot.mjs";

const args = process.argv.slice(2);
const opt = (n, d) => {
  const i = args.indexOf(`--${n}`);
  return i >= 0 ? args[i + 1] : d;
};
const KEY = opt("league");
const OUT = opt("out", "out");
const YEARS = opt("years", String(new Date().getUTCFullYear())).split(",").map(Number);

/** from / to = month-day window; exhibition games inside it are season type 1 (Summer League: every game). */
const one = (sport, league, from, to) => ({ sport, leagues: [league], from, to, type: 1 });
const LEAGUES = {
  nfl: one("football", "nfl", "07-28", "09-04"),
  nba: one("basketball", "nba", "09-27", "10-24"),
  nhl: one("hockey", "nhl", "09-15", "10-13"),
  mlb: one("baseball", "mlb", "02-18", "04-02"),
  wnba: one("basketball", "wnba", "04-22", "05-20"),
  "nba-summer": {
    sport: "basketball",
    leagues: ["las-vegas", "california", "utah", "golden-state", "sacramento", "orlando"].map(
      (p) => `nba-summer-${p}`,
    ),
    from: "06-28",
    to: "07-31",
    type: null,
  },
};
const L = LEAGUES[KEY];
if (!L) throw new Error(`--league must be one of ${Object.keys(LEAGUES).join(", ")}`);
const BOX = KEY === "nba-summer" ? "nba" : KEY;

const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  Accept: "application/json",
  Referer: "https://www.espn.com/",
};
let requests = 0;
let failed = 0;
/** Games whose lines came from somewhere other than ESPN's odds list. */
const found = {};
async function get(url, tries = 4) {
  for (let i = 0; i < tries; i++) {
    requests += 1;
    try {
      const r = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(25_000) });
      if (r.ok) return await r.json();
      if (r.status === 404 || r.status === 400) return null;
    } catch {
      // retry
    }
    await new Promise((res) => setTimeout(res, 800 * (i + 1)));
  }
  failed += 1;
  return null;
}
async function pool(items, n, fn) {
  let next = 0;
  await Promise.all(
    Array.from({ length: n }, async () => {
      while (next < items.length) await fn(items[next++]);
    }),
  );
}
/** Drop links and $ref noise, recursively. */
function clean(x) {
  if (Array.isArray(x)) return x.map(clean);
  if (!x || typeof x !== "object") return x;
  const drop = new Set(["$ref", "links", "link", "logos", "propBets", "provider"]);
  return Object.fromEntries(
    Object.entries(x)
      .filter(([k]) => !drop.has(k))
      .map(([k, v]) => [k, clean(v)]),
  );
}
const num = (v) => (v == null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));

async function finishedGames(league, year) {
  const days = [];
  for (
    let t = Date.parse(`${year}-${L.from}T12:00:00Z`);
    t <= Math.min(Date.parse(`${year}-${L.to}T12:00:00Z`), Date.now());
    t += 86_400_000
  )
    days.push(new Date(t).toISOString().slice(0, 10).replace(/-/g, ""));
  const games = new Map();
  await pool(days, 6, async (d) => {
    const sb = await get(
      `https://site.api.espn.com/apis/site/v2/sports/${L.sport}/${league}/scoreboard?dates=${d}&limit=500`,
    );
    for (const e of sb?.events ?? []) {
      const c = e.competitions?.[0];
      if (!c?.status?.type?.completed || (L.type && e.season?.type !== L.type)) continue;
      games.set(e.id, {
        id: String(e.id),
        comp: String(c.id),
        league,
        date: c.date ?? e.date,
        year,
        type: e.season?.type ?? null,
        name: e.shortName ?? e.name ?? "",
        note: c.notes?.[0]?.headline ?? "",
        venue: c.venue?.fullName ?? "",
        city: c.venue?.address?.city ?? "",
        state: c.venue?.address?.state ?? "",
        neutral: c.neutralSite ?? null,
        boardOdds: c.odds ?? [],
        teams: (c.competitors ?? []).map((k) => ({
          id: String(k.team?.id ?? ""),
          abbr: k.team?.abbreviation ?? "",
          name: k.team?.displayName ?? "",
          homeAway: k.homeAway ?? null,
          score: num(k.score?.value ?? k.score),
          ls: (k.linescores ?? []).map((q) => num(q.value ?? q.displayValue)),
        })),
      });
    }
  });
  return [...games.values()];
}

async function fill(g) {
  const base = `https://sports.core.api.espn.com/v2/sports/${L.sport}/leagues/${g.league}/events/${g.id}/competitions/${g.comp}/odds`;
  let list = await get(`${base}?limit=50`);
  g.lines = [];
  g.props = {};
  const s = await get(
    `https://site.api.espn.com/apis/site/v2/sports/${L.sport}/${g.league}/summary?event=${g.id}`,
  );
  if (!list?.items?.length) {
    // the list can be empty while a book's own page, or the game summary, still has the line
    const direct = (
      await Promise.all(["100", "58", "200"].map((b) => get(`${base}/${b}`, 1)))
    ).filter((o) => o && (o.overUnder != null || o.details || o.spread != null));
    const items = direct.length
      ? direct
      : [...(s?.pickcenter ?? []), ...(s?.odds ?? []), ...(g.boardOdds ?? [])].filter(
          (o) => o?.provider && (o.overUnder != null || o.spread != null || o.details),
        );
    if (items.length) {
      found[direct.length ? "book page" : "summary"] ??= 0;
      found[direct.length ? "book page" : "summary"] += 1;
      list = { items };
    }
  }
  delete g.boardOdds;
  for (const it of list?.items ?? []) {
    const o = it?.provider
      ? it
      : it?.$ref
        ? await get(it.$ref.replace("http://", "https://"))
        : null;
    if (!o) continue;
    const name = o.provider?.name ?? "";
    if (/\blive\b/i.test(name)) continue;
    const pid = String(o.provider?.id ?? /\/odds\/(\d+)/.exec(it?.$ref ?? "")?.[1] ?? "");
    g.lines.push({ id: pid, name, ...clean(o) });
    const first = await get(`${base}/${pid}/propBets?limit=1000&page=1`, 2);
    if (!first?.items?.length) continue;
    const items = [...first.items];
    for (let p = 2; p <= Math.min(Number(first.pageCount) || 1, 10); p++)
      items.push(...((await get(`${base}/${pid}/propBets?limit=1000&page=${p}`, 2))?.items ?? []));
    g.props[pid] = { name, rows: items.filter((x) => x?.type).map(compactProp) };
  }
  g.box = s ? boxFrom(s, BOX) : {};
  g.starters = (s?.boxscore?.players ?? []).flatMap((t) =>
    (t.statistics ?? []).flatMap((b) =>
      (b.athletes ?? []).filter((a) => a.starter).map((a) => String(a.athlete?.id ?? "")),
    ),
  );
}

for (const year of YEARS) {
  const games = (await Promise.all(L.leagues.map((l) => finishedGames(l, year)))).flat();
  games.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  await pool(games, 6, fill);
  if (!games.length) {
    console.log(`${KEY} ${year}: no games`);
    continue;
  }
  await mkdir(join(OUT, KEY), { recursive: true });
  await writeFile(
    join(OUT, KEY, `${year}.jsonl.gz`),
    gzipSync(games.map((g) => JSON.stringify(g)).join("\n") + "\n", { level: 9 }),
  );
  const books = {};
  let rows = 0;
  for (const g of games)
    for (const b of Object.values(g.props)) {
      books[b.name] = (books[b.name] ?? 0) + 1;
      rows += b.rows.length;
    }
  console.log(
    `${KEY} ${year}: ${games.length} games, ${games.filter((g) => g.lines.length).length} with lines, ` +
      `${games.filter((g) => Object.keys(g.props).length).length} with props (${rows} rows, ${JSON.stringify(books)}), ` +
      `${games.filter((g) => Object.keys(g.box).length).length} with box scores`,
  );
}
console.log(
  `${requests} requests, ${failed} failed; lines from elsewhere: ${JSON.stringify(found)}`,
);
