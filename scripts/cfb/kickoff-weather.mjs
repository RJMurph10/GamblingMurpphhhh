// Kickoff weather for college games (home stadium, kickoff hour to +3 h), saved for the ★ snow + wind
// unders and graded from what was saved: props-site/cfb/kickoff-weather-<season>.json,
// { "<espn id>": { snowIn, rainIn, wind, gust, temp, src, at } }.
//  - Upcoming games (next 8 days): Open-Meteo forecast, refreshed every run; frozen once the game kicks
//    off, so a pick is graded on the forecast it was made from.
//  - Finished games never saved before (earlier this season): Open-Meteo's measured weather ("actual").
// Domes and neutral sites are skipped. Units and window match research/football/scripts/fetch_cfb_weather.mjs.
// Usage: node scripts/cfb/kickoff-weather.mjs <out.json> <season> <cfb-stadiums.ts>
import fs from "node:fs";

const [out, seasonArg, stadiumsTs] = process.argv.slice(2);
const season = Number(seasonArg);
const saved = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, "utf8")) : { season, games: {} };
const STAD = {};
for (const m of fs.readFileSync(stadiumsTs, "utf8").matchAll(/^\s*(\d+):\s*\[([-\d.]+),\s*([-\d.]+),\s*"[^"]+"(,\s*1)?\]/gm))
  STAD[m[1]] = { lat: Number(m[2]), lon: Number(m[3]), dome: !!m[4] };

async function get(url) {
  for (let i = 0; i < 5; i++) {
    try {
      const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
      if (r.ok) return await r.json();
      if (r.status === 429) await new Promise((res) => setTimeout(res, 20000));
    } catch {}
    await new Promise((res) => setTimeout(res, 2000 * (i + 1)));
  }
  return null;
}

const B = "https://site.api.espn.com/apis/site/v2/sports/football/college-football";
const now = Date.now();
const games = [];
for (let week = 1; week <= 16; week++) {
  const d = await get(`${B}/scoreboard?groups=80&dates=${season}&seasontype=2&week=${week}&limit=400`);
  for (const e of d?.events ?? []) {
    const c = e.competitions?.[0];
    const home = c?.competitors?.find((x) => x.homeAway === "home");
    const s = STAD[home?.team?.id];
    if (!s || s.dome || c?.neutralSite || c?.venue?.indoor) continue;
    const t = Date.parse(e.date);
    const prev = saved.games[e.id];
    if (t <= now && prev) continue; // frozen at kickoff (forecast) or already measured
    if (t > now + 8 * 86400e3) continue; // beyond the forecast
    games.push({ id: e.id, t, home: home.team.id, ...s });
  }
}
const byStadium = {};
for (const g of games) (byStadium[g.home] ??= []).push(g);
console.log(`games to fill ${games.length} at ${Object.keys(byStadium).length} stadiums`);

const HOURLY = "hourly=temperature_2m,precipitation,rain,snowfall,wind_speed_10m,wind_gusts_10m";
const UNITS = "temperature_unit=fahrenheit&wind_speed_unit=mph&precipitation_unit=inch&timezone=GMT";
const day = (ms) => new Date(ms).toISOString().slice(0, 10);
function windowOf(h, g) {
  const i0 = h.time.indexOf(new Date(Math.floor(g.t / 3600e3) * 3600e3).toISOString().slice(0, 13) + ":00");
  if (i0 < 0) return null;
  const idx = [0, 1, 2, 3].map((k) => i0 + k).filter((k) => k < h.time.length);
  const sum = (key) => Math.round(idx.reduce((a, k) => a + (h[key][k] ?? 0), 0) * 1000) / 1000;
  return {
    snowIn: sum("snowfall"),
    rainIn: sum("rain"),
    wind: h.wind_speed_10m[i0],
    gust: Math.max(...idx.map((k) => h.wind_gusts_10m[k] ?? 0)),
    temp: h.temperature_2m[i0],
  };
}
let filled = 0;
for (const [home, list] of Object.entries(byStadium)) {
  const { lat, lon } = list[0];
  const oldest = Math.min(...list.map((g) => g.t));
  // forecast covers the last 14 days and the next 8; older finished games need the archive
  const fc = await get(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&${HOURLY}&past_days=14&forecast_days=8&${UNITS}`);
  const ar =
    oldest < now - 12 * 86400e3
      ? await get(`https://archive-api.open-meteo.com/v1/archive?latitude=${lat}&longitude=${lon}&start_date=${day(oldest - 86400e3)}&end_date=${day(now - 6 * 86400e3)}&${HOURLY}&${UNITS}`)
      : null;
  for (const g of list) {
    const upcoming = g.t > now;
    const w = (fc?.hourly && windowOf(fc.hourly, g)) || (ar?.hourly && windowOf(ar.hourly, g));
    if (!w) continue;
    saved.games[g.id] = { ...w, src: upcoming ? "forecast" : "actual", at: new Date().toISOString() };
    filled++;
  }
  await new Promise((res) => setTimeout(res, 300));
}
saved.season = season;
saved.updated = new Date().toISOString();
fs.writeFileSync(out, JSON.stringify(saved));
console.log(`filled ${filled}; saved ${Object.keys(saved.games).length} games`);
