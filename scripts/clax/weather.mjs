/**
 * Faceoff weather for every finished college lacrosse game, from Open-Meteo's archive (free, no key):
 * temperature (°F), precipitation (inches in the faceoff hour), wind and gusts (mph) and the WMO weather
 * code, at the hour of faceoff (Eastern; 1 PM when no time is saved) where the game was played:
 * the sheets' place for a game away from home, the saved place, the NCAA's tournament site, else the
 * home school's town (the same order as the site, src/lib/clax/clax.server.ts).
 *
 * Upcoming games in the next 15 days also get Open-Meteo's forecast for the faceoff hour (owner, Dec 20: so
 * the cold and snow unders fire before the game); a game's forecast is replaced by the archive once it's final.
 *
 *   node scripts/clax/weather.mjs <dir with ncaa-<year>.json and lines-<year>.json> <out dir> 2023 2024 …
 *   → <out dir>/weather-<year>.json
 *     { updated, games: { ncaaId: [tempF, precipIn, windMph, gustMph, code] }, forecastAt, forecast: { same } }
 */
import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const [dir, outDir, ...years] = process.argv.slice(2);
const DATA = join(dirname(fileURLToPath(import.meta.url)), "../../src/data/clax");
const TOWNS = JSON.parse(await readFile(join(DATA, "home-towns.json"), "utf8"));
const SITES = JSON.parse(await readFile(join(DATA, "ncaa-sites.json"), "utf8"));
const STATES = {
  AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado",
  CT: "Connecticut", DE: "Delaware", DC: "District of Columbia", FL: "Florida", GA: "Georgia",
  HI: "Hawaii", ID: "Idaho", IL: "Illinois", IN: "Indiana", IA: "Iowa", KS: "Kansas", KY: "Kentucky",
  LA: "Louisiana", ME: "Maine", MD: "Maryland", MA: "Massachusetts", MI: "Michigan", MN: "Minnesota",
  MS: "Mississippi", MO: "Missouri", MT: "Montana", NE: "Nebraska", NV: "Nevada", NH: "New Hampshire",
  NJ: "New Jersey", NM: "New Mexico", NY: "New York", NC: "North Carolina", ND: "North Dakota",
  OH: "Ohio", OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island",
  SC: "South Carolina", SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont",
  VA: "Virginia", WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming",
};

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

const geo = new Map();
async function locate(place) {
  if (geo.has(place)) return geo.get(place);
  const m = /^(.+),\s*([A-Z]{2})$/.exec(place);
  let hit = null;
  if (m) {
    const j = await get(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(m[1])}&count=20&language=en&format=json&countryCode=US`,
    );
    hit = (j?.results ?? []).find((r) => r.admin1 === STATES[m[2]]) ?? null;
  }
  const at = hit ? { lat: hit.latitude, lon: hit.longitude } : null;
  geo.set(place, at);
  return at;
}

/** The Eastern day and hour of faceoff. */
function faceoff(g, lines) {
  const t = lines?.times?.[g[0]];
  const day = g[1].slice(0, 10);
  if (t) return { day, hour: Number(t.slice(0, 2)) };
  if (g[1].length > 10) {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat("en-CA", {
        timeZone: "America/New_York",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        hourCycle: "h23",
      })
        .formatToParts(new Date(g[1]))
        .map((p) => [p.type, p.value]),
    );
    const hour = Number(parts.hour);
    if (hour >= 9) return { day: `${parts.year}-${parts.month}-${parts.day}`, hour };
  }
  return { day, hour: 13 };
}

for (const year of years) {
  const ncaa = JSON.parse(await readFile(join(dir, `ncaa-${year}.json`), "utf8"));
  const lines = JSON.parse(await readFile(join(dir, `lines-${year}.json`), "utf8").catch(() => "{}"));
  const finals = ncaa.games.filter((g) => g[2] === "final");
  const today = new Date(Date.now() - 5 * 3_600_000).toISOString().slice(0, 10);
  const horizon = new Date(Date.now() + 15 * 86_400_000).toISOString().slice(0, 10);
  const upcoming = ncaa.games.filter(
    (g) => g[2] !== "final" && g[1].slice(0, 10) >= today && g[1].slice(0, 10) <= horizon,
  );
  const lastDay = finals.length ? finals[finals.length - 1][1].slice(0, 10) : "";
  const neutralFrom =
    lastDay.slice(5, 7) === "05"
      ? new Date(Date.parse(`${lastDay}T12:00:00Z`) - 10 * 86_400_000).toISOString().slice(0, 10)
      : "";
  const placeOf = (g, f) =>
    g[12] ||
    lines.places?.[g[0]] ||
    (neutralFrom && f.day >= neutralFrom ? SITES[f.day]?.[1] : undefined) ||
    (neutralFrom && f.day >= neutralFrom ? undefined : TOWNS[g[3]]);
  const byPlace = new Map();
  for (const g of finals) {
    const f = faceoff(g, lines);
    const place = placeOf(g, f);
    if (!place) continue;
    if (!byPlace.has(place)) byPlace.set(place, []);
    byPlace.get(place).push({ id: g[0], ...f });
  }
  const out = {};
  let located = 0;
  for (const [place, games] of byPlace) {
    const at = await locate(place);
    if (!at) continue;
    located += 1;
    const days = games.map((x) => x.day).sort();
    const j = await get(
      `https://archive-api.open-meteo.com/v1/archive?latitude=${at.lat}&longitude=${at.lon}` +
        `&start_date=${days[0]}&end_date=${days[days.length - 1]}` +
        `&hourly=temperature_2m,precipitation,wind_speed_10m,wind_gusts_10m,weather_code` +
        `&temperature_unit=fahrenheit&wind_speed_unit=mph&precipitation_unit=inch&timezone=America%2FNew_York`,
    );
    const h = j?.hourly;
    if (!h?.time?.length) continue;
    const idx = new Map(h.time.map((ts, i) => [ts, i]));
    for (const x of games) {
      const i = idx.get(`${x.day}T${String(x.hour).padStart(2, "0")}:00`);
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
  // the forecast for upcoming games (same fields, the faceoff hour where the game will be played)
  const forecast = {};
  const ahead = new Map();
  for (const g of upcoming) {
    const f = faceoff(g, lines);
    // a May game with no announced site yet is skipped rather than guessed
    const place = g[12] || lines.places?.[g[0]] || SITES[f.day]?.[1] || (f.day.slice(5, 7) === "05" ? undefined : TOWNS[g[3]]);
    if (!place) continue;
    if (!ahead.has(place)) ahead.set(place, []);
    ahead.get(place).push({ id: g[0], ...f });
  }
  for (const [place, games] of ahead) {
    const at = await locate(place);
    if (!at) continue;
    const days = games.map((x) => x.day).sort();
    const j = await get(
      `https://api.open-meteo.com/v1/forecast?latitude=${at.lat}&longitude=${at.lon}` +
        `&start_date=${days[0]}&end_date=${days[days.length - 1]}` +
        `&hourly=temperature_2m,precipitation,wind_speed_10m,wind_gusts_10m,weather_code` +
        `&temperature_unit=fahrenheit&wind_speed_unit=mph&precipitation_unit=inch&timezone=America%2FNew_York`,
    );
    const h = j?.hourly;
    if (!h?.time?.length) continue;
    const idx = new Map(h.time.map((ts, i) => [ts, i]));
    for (const x of games) {
      const i = idx.get(`${x.day}T${String(x.hour).padStart(2, "0")}:00`);
      if (i === undefined || h.temperature_2m[i] == null) continue;
      forecast[x.id] = [
        Math.round(h.temperature_2m[i]),
        Math.round((h.precipitation[i] ?? 0) * 100) / 100,
        Math.round(h.wind_speed_10m[i] ?? 0),
        Math.round(h.wind_gusts_10m[i] ?? 0),
        h.weather_code[i] ?? null,
      ];
    }
    await new Promise((res) => setTimeout(res, 300));
  }
  await writeFile(
    join(outDir, `weather-${year}.json`),
    JSON.stringify({ updated: new Date().toISOString(), games: out, forecastAt: new Date().toISOString(), forecast }),
  );
  if (upcoming.length) console.log(`${year}: forecast for ${Object.keys(forecast).length} of ${upcoming.length} upcoming games`);
  console.log(
    `${year}: weather for ${Object.keys(out).length} of ${finals.length} finished games (${located}/${byPlace.size} places located)`,
  );
}
