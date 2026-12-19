#!/usr/bin/env node
/**
 * Men's college lacrosse (NCAA Division I) results and schedule for a season from the NCAA's scoreboard
 * feed (data.ncaa.com, the feed behind ncaa.com; the newer GraphQL feed for days the old one lacks),
 * saved as one file the site reads: <out>/clax/ncaa-<year>.json
 *   { season, updated, teams: { seo: [short, full, conference] },
 *     games: [[id, start (UTC ISO; just the day when the NCAA has no time), state, homeSeo, homeScore, homeRank, awaySeo, awayScore, awayRank, final, url]] }
 * state: "final" | "live" | "pre"; scores null before the game; ranks "" when unranked; final is the
 * NCAA's final note ("Final/OT"). Runs in .github/workflows/clax-ncaa.yml.
 *
 *   node scripts/clax/export-ncaa.mjs 2026 out   → out/clax/ncaa-2026.json
 */
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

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

const list = [...games.values()].sort(
  (x, y) => x[1].localeCompare(y[1]) || x[0].localeCompare(y[0]),
);
await mkdir(join(OUT, "clax"), { recursive: true });
await writeFile(
  join(OUT, "clax", `ncaa-${YEAR}.json`),
  JSON.stringify({ season: YEAR, updated: new Date().toISOString(), teams, games: list }),
);
console.log(
  `men's lacrosse ${YEAR}: ${list.length} games (${list.filter((g) => g[2] === "final").length} final, ${fromGql} from GraphQL), ${Object.keys(teams).length} teams, ${missed} days unread`,
);
