/**
 * Faceoff weather for every PLL game, from Open-Meteo's archive (free, no key): temperature (°F),
 * precipitation (inches in the faceoff hour), wind and gusts (mph) and the WMO weather code, where the
 * week was played (the host city in the owner's schedules, src/data/pll-*-schedule.json; 2019-2021 from
 * src/data/pll-2019-2021.json) at the hour of faceoff (ESPN's saved start times in props-site
 * probes/pll-espn-<year>.json, else a saved line's start time, else 7 PM local).
 *
 *   node scripts/pll/weather.mjs <props-site dir> <out dir>
 *   → <out dir>/pll/weather.json  { updated, games: { gameId: [tempF, precipIn, windMph, gustMph, code, indoor?] } }
 *
 * Indoor host sites (Frisco's Ford Center at The Star, 2022-23 "Dallas" weeks) get [null…, 1]: no
 * weather. Host-city coordinates are fixed here (the PLL plays at one stadium a weekend).
 */
import { existsSync, readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const [site, outDir] = process.argv.slice(2);
const DATA = join(dirname(fileURLToPath(import.meta.url)), "../../src/data");

/** Host city → [lat, lon, IANA zone, indoor]. */
const PLACES = {
  "Salt Lake City, UT": [40.58, -111.89, "America/Denver"],
  "Sandy, UT": [40.58, -111.89, "America/Denver"],
  "Herriman, UT": [40.49, -112.02, "America/Denver"],
  "Denver, CO": [39.81, -104.89, "America/Denver"],
  "Commerce City, CO": [39.81, -104.89, "America/Denver"],
  "Colorado Springs, CO": [38.83, -104.82, "America/Denver"],
  "Charlotte, NC": [35.21, -80.83, "America/New_York"],
  "Baltimore, MD": [39.33, -76.62, "America/New_York"],
  "Annapolis, MD": [38.98, -76.5, "America/New_York"],
  "Boston, MA": [42.37, -71.13, "America/New_York"],
  "Foxborough, MA": [42.09, -71.26, "America/New_York"],
  "Rhode Island": [41.92, -71.54, "America/New_York"],
  "Fairfield, CT": [41.16, -73.26, "America/New_York"],
  "Albany, NY": [42.69, -73.82, "America/New_York"],
  "Long Island, NY": [40.71, -73.6, "America/New_York"],
  "Long Island": [40.71, -73.6, "America/New_York"],
  "Hempstead, NY": [40.71, -73.6, "America/New_York"],
  "Harrison, NJ": [40.74, -74.15, "America/New_York"],
  "New Jersey": [40.74, -74.15, "America/New_York"],
  "Philadelphia, PA": [39.83, -75.38, "America/New_York"],
  "Chester, PA": [39.83, -75.38, "America/New_York"],
  "Washington, D.C.": [38.87, -77.01, "America/New_York"],
  "Washington, DC": [38.87, -77.01, "America/New_York"],
  "Columbus, OH": [39.99, -83.02, "America/New_York"],
  "Atlanta, GA": [33.75, -84.39, "America/New_York"],
  "Kennesaw, GA": [34.03, -84.58, "America/New_York"],
  "Louisville, KY": [38.25, -85.76, "America/New_York"],
  "Minneapolis, MN": [44.95, -93.17, "America/Chicago"],
  "Eagan, MN": [44.82, -93.17, "America/Chicago"],
  "Chicago, IL": [41.73, -87.8, "America/Chicago"],
  "Bridgeview, IL": [41.73, -87.8, "America/Chicago"],
  "Kansas City, MO": [39.1, -94.58, "America/Chicago"],
  "Dallas, TX": [33.11, -96.83, "America/Chicago", true],
  "San Diego, CA": [32.77, -117.19, "America/Los_Angeles"],
  "San Jose, CA": [37.35, -121.92, "America/Los_Angeles"],
  "Seattle, WA": [47.46, -122.25, "America/Los_Angeles"],
  "Hamilton, ON": [43.25, -79.83, "America/Toronto"],
};

/** "Foxborough, MA (Boston)" → "Foxborough, MA"; "Hempstead Long Island (New York)" → "Hempstead, NY". */
function placeOf(city) {
  if (!city) return null;
  const c = city.replace(/\s*\(.*\)\s*$/, "").trim();
  if (PLACES[c]) return c;
  if (/hempstead/i.test(c)) return "Hempstead, NY";
  return PLACES[city] ? city : null;
}

const get = async (u) => {
  for (let t = 0; t < 5; t++) {
    try {
      const r = await fetch(u, { signal: AbortSignal.timeout(30_000) });
      if (r.ok) return await r.json();
      if (r.status === 400) return null;
    } catch {
      // retry
    }
    await new Promise((res) => setTimeout(res, 3000 * (t + 1)));
  }
  return null;
};

// start times: ESPN's saved scoreboards, then the saved lines
const startById = new Map();
for (let y = 2019; y <= 2030; y++) {
  const f = join(site, "probes", `pll-espn-${y}.json`);
  if (!existsSync(f)) continue;
  const j = JSON.parse(readFileSync(f, "utf8"));
  const list = Array.isArray(j) ? j : (j.events ?? j.games ?? []);
  for (const e of Array.isArray(list) ? list : [])
    if (e?.id && /T\d\d:\d\d/.test(e.date ?? "")) startById.set(String(e.id), e.date);
}
const lineStarts = [];
const linesFile = join(site, "lines", "pll.json");
if (existsSync(linesFile))
  for (const g of Object.values(JSON.parse(readFileSync(linesFile, "utf8")).games ?? {}))
    if (g?.commence) lineStarts.push(g);
const nick = (s) => String(s ?? "").toLowerCase().split(" ").pop();

// every game: id, day, host place, start time if known
const games = [];
for (let y = 2022; y <= 2030; y++) {
  const f = join(DATA, `pll-${y}-schedule.json`);
  if (!existsSync(f)) continue;
  for (const w of JSON.parse(readFileSync(f, "utf8")).weeks ?? [])
    for (const g of w.games ?? []) {
      const id = g.espnId ? String(g.espnId) : null;
      if (!id) continue;
      let start = startById.get(id);
      if (!start) {
        // a saved line for the same two clubs starting that day or the next (UTC runs a day ahead at night)
        const t0 = Date.parse(`${g.date}T00:00:00Z`);
        const hit = lineStarts.find((l) => {
          const t = Date.parse(l.commence);
          return (
            t >= t0 &&
            t < t0 + 2 * 86_400_000 &&
            [nick(l.home), nick(l.away)].sort().join() === [nick(g.home), nick(g.away)].sort().join()
          );
        });
        if (hit) start = hit.commence;
      }
      games.push({ id, day: g.date, place: placeOf(w.city), start });
    }
}
const early = JSON.parse(readFileSync(join(DATA, "pll-2019-2021.json"), "utf8"));
for (const g of early.games ?? []) {
  const place = placeOf(g.city) ?? (g.season === 2020 ? "Herriman, UT" : null);
  games.push({ id: String(g.id), day: g.date.slice(0, 10), place, start: g.date.length > 10 ? g.date : undefined });
}

/** Local day and hour of faceoff (7 PM local when no time is saved). */
function localStart(g, zone) {
  if (!g.start) return { day: g.day, hour: 19 };
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date(g.start))
      .map((x) => [x.type, x.value]),
  );
  return { day: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) };
}

const out = {};
const byPlace = new Map();
let unplaced = 0;
for (const g of games) {
  if (!g.place) {
    unplaced += 1;
    continue;
  }
  const [, , zone, indoor] = PLACES[g.place];
  if (indoor) {
    out[g.id] = [null, null, null, null, null, 1];
    continue;
  }
  if (!byPlace.has(g.place)) byPlace.set(g.place, []);
  byPlace.get(g.place).push({ id: g.id, ...localStart(g, zone) });
}
for (const [place, list] of byPlace) {
  const [lat, lon, zone] = PLACES[place];
  // one request per place per season
  const bySeason = new Map();
  for (const x of list) {
    const s = x.day.slice(0, 4);
    if (!bySeason.has(s)) bySeason.set(s, []);
    bySeason.get(s).push(x);
  }
  for (const xs of bySeason.values()) {
    const days = xs.map((x) => x.day).sort();
    const j = await get(
      `https://archive-api.open-meteo.com/v1/archive?latitude=${lat}&longitude=${lon}` +
        `&start_date=${days[0]}&end_date=${days[days.length - 1]}` +
        `&hourly=temperature_2m,precipitation,wind_speed_10m,wind_gusts_10m,weather_code` +
        `&temperature_unit=fahrenheit&wind_speed_unit=mph&precipitation_unit=inch&timezone=${encodeURIComponent(zone)}`,
    );
    const h = j?.hourly;
    if (!h?.time?.length) continue;
    const idx = new Map(h.time.map((ts, i) => [ts, i]));
    for (const x of xs) {
      const i = idx.get(`${x.day}T${String(Math.min(23, x.hour)).padStart(2, "0")}:00`);
      if (i === undefined || h.temperature_2m[i] == null) continue;
      out[x.id] = [
        Math.round(h.temperature_2m[i]),
        Math.round((h.precipitation[i] ?? 0) * 100) / 100,
        Math.round(h.wind_speed_10m[i] ?? 0),
        Math.round(h.wind_gusts_10m[i] ?? 0),
        h.weather_code[i] ?? null,
      ];
    }
    await new Promise((res) => setTimeout(res, 300));
  }
}
await mkdir(join(outDir, "pll"), { recursive: true });
await writeFile(
  join(outDir, "pll", "weather.json"),
  JSON.stringify({ updated: new Date().toISOString(), games: out }),
);
const timed = games.filter((g) => g.start).length;
console.log(
  `PLL weather for ${Object.keys(out).length} of ${games.length} games (${timed} with a saved start time; ${unplaced} without a host city)`,
);
