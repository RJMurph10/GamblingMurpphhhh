#!/usr/bin/env node
/**
 * Men's college lacrosse (NCAA Division I) results and schedule for a season from the NCAA's scoreboard
 * feed (data.ncaa.com, the feed behind ncaa.com; the newer GraphQL feed for days the old one lacks),
 * saved as one file the site reads: <out>/clax/ncaa-<year>.json
 *   { season, updated, teams: { seo: [short, full, conference] }, espn: { seo: ESPN school id },
 *     games: [[id, start (UTC ISO; just the day when the NCAA has no time), state, homeSeo, homeScore, homeRank, awaySeo, awayScore, awayRank, final, url,
 *              venue, "City, ST", neutral (1 or 0), awayQuarters[], homeQuarters[]]] }
 * Where each game was played comes from ESPN's college lacrosse scoreboard (the same source as college
 * football's places), matched by the schools' ESPN ids (src/data/clax/espn-teams.json, plus ids learned
 * from games where the other school is known); the NCAA's game page fills any it misses.
 * state: "final" | "live" | "pre"; scores null before the game; ranks "" when unranked; final is the
 * NCAA's final note ("Final/OT"). Runs in .github/workflows/clax-ncaa.yml.
 *
 *   node scripts/clax/export-ncaa.mjs 2026 out   → out/clax/ncaa-2026.json
 */
import { mkdir, writeFile } from "node:fs/promises";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const YEAR = Number(process.argv[2]);
const OUT = process.argv[3] ?? "out";
if (!Number.isFinite(YEAR)) throw new Error("usage: export-ncaa.mjs <year> <out>");
const HEADERS = { "User-Agent": "Mozilla/5.0 (gamblingnfl research)", Accept: "application/json" };

async function get(url, tries = 4) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(25_000) });
      if (r.ok) return await r.json();
      if (r.status === 404) return null;
    } catch {
      // retry
    }
    await new Promise((res) => setTimeout(res, 800 * (i + 1)));
  }
  return null;
}

const GQL_HASH = "7287cda610a9326931931080cb3a604828febe6fe3c9016a7e4a36db99efdb7c";
const gqlUrl = (d) => {
  const [y, m, dd] = d.split("-");
  return `https://sdataprod.ncaa.com/?meta=GetContests_web&extensions=${encodeURIComponent(
    JSON.stringify({ persistedQuery: { version: 1, sha256Hash: GQL_HASH } }),
  )}&variables=${encodeURIComponent(
    JSON.stringify({
      sportCode: "MLA",
      division: 1,
      seasonYear: Number(y) - 1,
      contestDate: `${m}/${dd}/${y}`,
      week: null,
    }),
  )}`;
};

const stateOf = (s) => {
  const t = String(s ?? "").toLowerCase();
  return t === "f" || t.startsWith("final")
    ? "final"
    : t === "i" || t === "live" || t.startsWith("in")
      ? "live"
      : "pre";
};
/** UTC offset of New York on a day (-4 in daylight time, else -5). */
function etOffset(day) {
  const d = new Date(`${day}T17:00:00Z`);
  const ny = Number(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York",
      hour: "numeric",
      hour12: false,
    }).format(d),
  );
  return ny - 17;
}
/**
 * The faceoff as UTC ISO from the NCAA's start-time text ("7:00PM ET", "12:00 PM", "19:00"); just the
 * day ("2026-02-14") when there's no time (TBA). The feed's epoch is only the day at midnight Eastern.
 */
function iso(text, day) {
  const m = /(\d{1,2}):(\d{2})\s*([AP])?\.?M?/i.exec(String(text ?? ""));
  if (!m) return day;
  let h = Number(m[1]) % 12;
  if (m[3]?.toUpperCase() === "P") h += 12;
  else if (!m[3]) h = Number(m[1]);
  // a placeholder ("12:00 AM"): no college lacrosse is played before 9 AM Eastern
  if (h < 9) return day;
  const utc = Date.UTC(
    Number(day.slice(0, 4)),
    Number(day.slice(5, 7)) - 1,
    Number(day.slice(8, 10)),
    h - etOffset(day),
    Number(m[2]),
  );
  return new Date(utc).toISOString().replace(":00.000Z", "Z");
}
/** "big-ten" → "Big Ten", "acc" → "ACC", "atlantic-10" → "Atlantic 10" (the NCAA gives slugs). */
const confName = (c) =>
  String(c ?? "")
    .split("-")
    .filter(Boolean)
    .map((w) =>
      /^(acc|sec|caa|asun|nec|maac|wcc|mac|aac|mvc|swac|meac|ovc|a10)$/.test(w)
        ? w.toUpperCase()
        : w[0].toUpperCase() + w.slice(1),
    )
    .join(" ");
const num = (v) => (v === "" || v == null || !Number.isFinite(Number(v)) ? null : Number(v));

const teams = {};
const games = new Map();
const addTeam = (seo, short, full, conf) => {
  if (!seo) return;
  const t = teams[seo] ?? ["", "", ""];
  teams[seo] = [short || t[0], full || t[1] || short, conf || t[2]];
};

// late January (early openers) through the championship weekend
const days = [];
for (let t = Date.UTC(YEAR, 0, 20); t <= Date.UTC(YEAR, 5, 5); t += 86_400_000)
  days.push(new Date(t).toISOString().slice(0, 10));
let next = 0;
let fromGql = 0;
let missed = 0;
await Promise.all(
  Array.from({ length: 6 }, async () => {
    while (next < days.length) {
      const d = days[next++];
      const j = await get(
        `https://data.ncaa.com/casablanca/scoreboard/lacrosse-men/d1/${d.replace(/-/g, "/")}/scoreboard.json`,
      );
      if (j?.games) {
        for (const { game: g } of j.games) {
          if (!g?.gameID || !g.home?.names?.seo || !g.away?.names?.seo) continue;
          const h = g.home;
          const a = g.away;
          addTeam(
            h.names.seo,
            h.names.short,
            h.names.full,
            h.conferences?.[0]?.conferenceName || confName(h.conferences?.[0]?.conferenceSeo),
          );
          addTeam(
            a.names.seo,
            a.names.short,
            a.names.full,
            a.conferences?.[0]?.conferenceName || confName(a.conferences?.[0]?.conferenceSeo),
          );
          games.set(String(g.gameID), [
            String(g.gameID),
            iso(g.startTime, d),
            stateOf(g.gameState),
            h.names.seo,
            num(h.score),
            String(h.rank ?? ""),
            a.names.seo,
            num(a.score),
            String(a.rank ?? ""),
            String(g.finalMessage ?? ""),
            String(g.url ?? ""),
          ]);
        }
        continue;
      }
      const q = await get(gqlUrl(d));
      const list = q?.data?.contests;
      if (!list) {
        missed += 1;
        continue;
      }
      for (const c of list) {
        const id = String(c.contestId ?? "");
        const h = c.teams?.find((t) => t.isHome);
        const a = c.teams?.find((t) => !t.isHome);
        if (!id || !h?.seoname || !a?.seoname) continue;
        fromGql += 1;
        addTeam(h.seoname, h.nameShort, h.nameShort, confName(h.conferenceSeo));
        addTeam(a.seoname, a.nameShort, a.nameShort, confName(a.conferenceSeo));
        games.set(id, [
          id,
          iso(c.startTime ?? c.startTimeDisplay, d),
          stateOf(c.gameState),
          h.seoname,
          num(h.score),
          String(h.teamRank ?? ""),
          a.seoname,
          num(a.score),
          String(a.teamRank ?? ""),
          String(c.finalMessage ?? ""),
          String(c.url ?? ""),
        ]);
      }
    }
  }),
);

// ── where each game was played ──
const ESPN = JSON.parse(
  await readFile(
    join(dirname(fileURLToPath(import.meta.url)), "../../src/data/clax/espn-teams.json"),
    "utf8",
  ).catch(() => "{}"),
);
const espnOf = Object.fromEntries(Object.entries(ESPN).map(([seo, [id]]) => [seo, String(id)]));
const learned = {};
const idOf = (seo) => espnOf[seo] ?? learned[seo];
const placeOf = (v) => {
  const a = v?.address ?? {};
  const where = [a.city, a.state].filter(Boolean).join(", ");
  return [String(v?.fullName ?? ""), where];
};
const byDay = new Map();
for (const g of games.values()) {
  const d = g[1].slice(0, 10);
  if (!byDay.has(d)) byDay.set(d, []);
  byDay.get(d).push(g);
}
let espnDays = 0;
let scored = 0;
// ESPN's lacrosse scoreboard leaves the venue out: its game summary has it
const espnEvent = new Map();
let placed = 0;
const dayList = [...byDay.keys()];
let nd = 0;
await Promise.all(
  Array.from({ length: 4 }, async () => {
    while (nd < dayList.length) {
      const d = dayList[nd++];
      // ESPN's day can run past midnight Eastern: read the day and the one after
      const next = new Date(Date.parse(`${d}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
      const events = [];
      for (const day of [d, next]) {
        const j = await get(
          `https://site.api.espn.com/apis/site/v2/sports/lacrosse/mens-college-lacrosse/scoreboard?dates=${day.replace(/-/g, "")}&limit=500`,
        );
        if (j?.events?.length) {
          espnDays += 1;
          events.push(...j.events);
        }
      }
      for (const g of byDay.get(d)) {
        const [, , , hSeo, , , aSeo] = g;
        for (const ev of events) {
          const c = ev.competitions?.[0];
          const h = c?.competitors?.find((x) => x.homeAway === "home");
          const a = c?.competitors?.find((x) => x.homeAway === "away");
          if (!h || !a) continue;
          const hId = String(h.team?.id ?? h.id ?? "");
          const aId = String(a.team?.id ?? a.id ?? "");
          const ids = [hId, aId];
          const hk = idOf(hSeo);
          const ak = idOf(aSeo);
          // both known and both match (either way round: a neutral site's "home" can differ), or one
          // known and on its side, which teaches the other school's id
          const both = hk && ak && ids.includes(hk) && ids.includes(ak);
          const oneH = hk && !ak && ids.includes(hk);
          const oneA = ak && !hk && ids.includes(ak);
          if (!both && !oneH && !oneA) continue;
          if (oneH) learned[aSeo] = hk === hId ? aId : hId;
          if (oneA) learned[hSeo] = ak === aId ? hId : aId;
          // quarter-by-quarter scoring (ESPN's linescores), in the NCAA's home/away order
          const espnHomeIsHome = hk ? hk === hId : ak === aId;
          const lines = (x) =>
            (x?.linescores ?? []).map((q) => Number(q.value ?? q.displayValue ?? 0));
          const [ncaaHome, ncaaAway] = espnHomeIsHome ? [h, a] : [a, h];
          if (lines(ncaaHome).length && lines(ncaaAway).length) {
            g[14] = lines(ncaaAway);
            g[15] = lines(ncaaHome);
            scored += 1;
          }
          const [venue, where] = placeOf(c.venue);
          if (venue || where) {
            g[11] = venue;
            g[12] = where;
            g[13] = c.neutralSite ? 1 : 0;
            placed += 1;
          } else espnEvent.set(g, String(ev.id));
          break;
        }
      }
    }
  }),
);
let fromSummary = 0;
const pending = [...espnEvent.entries()];
let ns = 0;
await Promise.all(
  Array.from({ length: 4 }, async () => {
    while (ns < pending.length) {
      const [g, id] = pending[ns++];
      const j = await get(
        `https://site.api.espn.com/apis/site/v2/sports/lacrosse/mens-college-lacrosse/summary?event=${id}`,
        2,
      );
      const v = j?.gameInfo?.venue;
      const [venue, where] = placeOf(v);
      if (venue || where) {
        g[11] = venue;
        g[12] = where;
        g[13] = j?.header?.competitions?.[0]?.neutralSite ? 1 : 0;
        fromSummary += 1;
      }
    }
  }),
);
// the NCAA's own game page for any game ESPN didn't place
let fromNcaa = 0;
const unplaced = [...games.values()].filter((g) => !g[12] && g[2] === "final");
let nu = 0;
await Promise.all(
  Array.from({ length: 4 }, async () => {
    while (nu < unplaced.length) {
      const g = unplaced[nu++];
      const j = await get(`https://data.ncaa.com/casablanca/game/${g[0]}/gameInfo.json`, 2);
      const v = j?.venue ?? j?.contests?.[0]?.venue ?? null;
      const name = String(v?.name ?? v?.venueName ?? "");
      const where = [v?.city, v?.state].filter(Boolean).join(", ");
      if (name || where) {
        g[11] = name;
        g[12] = where;
        g[13] = v?.neutral || j?.neutralSite ? 1 : 0;
        fromNcaa += 1;
      }
    }
  }),
);
for (const g of games.values())
  if (g.length > 11) for (let i = 11; i < 14; i++) g[i] ??= i === 13 ? 0 : "";

const list = [...games.values()].sort(
  (x, y) => x[1].localeCompare(y[1]) || x[0].localeCompare(y[0]),
);
await mkdir(join(OUT, "clax"), { recursive: true });
await writeFile(
  join(OUT, "clax", `ncaa-${YEAR}.json`),
  JSON.stringify({
    season: YEAR,
    updated: new Date().toISOString(),
    teams,
    espn: learned,
    games: list,
  }),
);
console.log(
  `men's lacrosse ${YEAR}: ${list.length} games (${list.filter((g) => g[2] === "final").length} final, ${fromGql} from GraphQL), ${Object.keys(teams).length} teams, ${missed} days unread; quarter scores: ${scored}; places: ${placed} from ESPN's scoreboard, ${fromSummary} from its game pages (${espnEvent.size} matched, ${espnDays} ESPN days), ${fromNcaa} from the NCAA; ${Object.keys(learned).length} ESPN ids learned`,
);
