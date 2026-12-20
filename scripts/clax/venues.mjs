/**
 * Where each college lacrosse game was played, from ncaa.com's game center (its "game" query names the
 * venue): props-site clax/venues-<year>.json = { "updated", "games": { "<row id>": [venue, "City, ST"] } }.
 * Indoor venues (the Syracuse dome, field houses) matter for the weather: a dome game has no weather.
 *
 *   node scripts/clax/venues.mjs <saved-dir> <out-dir> <year> [<year>...]
 * Games already saved are skipped.
 */
import fs from "node:fs";
import path from "node:path";

const [saved, out, ...years] = process.argv.slice(2);
const HEADERS = { "user-agent": "Mozilla/5.0 (GamblingNFL research)", accept: "*/*" };
const Q = "GetGamecenterGameById_web";

async function get(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(25_000) });
      if (r.ok) return await r.text();
      if (r.status === 404) return null;
    } catch {
      // retry
    }
    await new Promise((res) => setTimeout(res, 1000 * (i + 1)));
  }
  return null;
}

let hash = null;
const url = (id) =>
  `https://sdataprod.ncaa.com/?meta=${Q}&extensions=${encodeURIComponent(
    JSON.stringify({ persistedQuery: { version: 1, sha256Hash: hash } }),
  )}&variables=${encodeURIComponent(JSON.stringify({ id: String(id), week: null, staticTestEnv: null }))}`;

/** The first object under a "venue"/"location" key that has a name. */
function findVenue(node) {
  if (!node || typeof node !== "object") return null;
  for (const [k, v] of Object.entries(node)) {
    if (/^(venue|location)$/i.test(k) && v && typeof v === "object") {
      const name = v.name ?? v.venueName ?? v.fullName;
      if (name) return v;
    }
  }
  for (const v of Object.values(node)) {
    const f = findVenue(v);
    if (f) return f;
  }
  return null;
}

let shown = false;
for (const year of years) {
  const season = JSON.parse(fs.readFileSync(path.join(saved, "clax", `ncaa-${year}.json`), "utf8"));
  const rows = (season.games ?? season).filter((r) => r[2] === "final");
  const file = path.join(saved, "clax", `venues-${year}.json`);
  const have = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")).games : {};
  const games = { ...have };
  let got = 0;
  let i = 0;
  const todo = rows.filter((r) => !have[r[0]]);
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      while (i < todo.length) {
        const r = todo[i++];
        let id = /^\/game\/(\d+)$/.exec(String(r[10] ?? ""))?.[1];
        if (!id && String(r[10] ?? "").startsWith("/game/")) {
          const page = (await get(`https://www.ncaa.com${r[10]}`)) ?? "";
          id = /"gameEventId"\s*:\s*"?(\d{5,})/.exec(page)?.[1];
        }
        if (!id) continue;
        if (!hash) {
          const page = (await get(`https://www.ncaa.com/game/${id}`)) ?? "";
          hash = new RegExp(`"${Q}"\\s*:\\s*"([0-9a-f]{64})"`).exec(page)?.[1] ?? null;
          if (!hash) continue;
        }
        const text = await get(url(id));
        if (!text) continue;
        const j = JSON.parse(text);
        if (!shown) {
          shown = true;
          const c = j?.data?.contests?.[0] ?? {};
          console.log("contest keys:", Object.keys(c).join(","));
          console.log("venue-ish:", JSON.stringify(Object.fromEntries(Object.entries(c).filter(([k]) => /venue|location|site|city|state|arena|stadium/i.test(k)))));
        }
        const v = findVenue(j);
        if (!v) continue;
        const name = String(v.name ?? v.venueName ?? v.fullName ?? "").trim();
        const where = [v.city, v.state ?? v.stateAbbrev].filter(Boolean).join(", ");
        games[r[0]] = [name, where];
        got += 1;
      }
    }),
  );
  fs.mkdirSync(path.join(out, "clax"), { recursive: true });
  fs.writeFileSync(
    path.join(out, "clax", `venues-${year}.json`),
    JSON.stringify({ updated: new Date().toISOString(), games }),
  );
  console.log(`${year}: venues for ${got} new of ${todo.length} games (${Object.keys(games).length} saved)`);
}
