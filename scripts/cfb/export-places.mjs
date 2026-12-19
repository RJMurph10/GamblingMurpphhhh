#!/usr/bin/env node
/**
 * Where every FBS game of a past college football season was played, from ESPN's weekly scoreboards
 * (about 17 requests a season): <year>-places.json on the cfb-history branch,
 *   { gameId: [location, venue, note] }  ("Atlanta, GA", "Mercedes-Benz Stadium", "SEC Championship")
 * for the team pages' past seasons (src/data/cfb/past-seasons.ts). Runs in .github/workflows/cfb-places.yml.
 *
 *   node scripts/cfb/export-places.mjs 2024 out   → out/2024-places.json
 */
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const YEAR = Number(process.argv[2]);
const OUT = process.argv[3] ?? "out";
if (!Number.isFinite(YEAR)) throw new Error("usage: export-places.mjs <year> <out>");
const SITE = "https://site.api.espn.com/apis/site/v2/sports/football/college-football";
const H = { "User-Agent": "GamblingNFL/1.0", Accept: "application/json" };

async function get(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: H, signal: AbortSignal.timeout(20_000) });
      if (r.ok) return await r.json();
      if (r.status === 404) return null;
    } catch {
      // retry
    }
    await new Promise((res) => setTimeout(res, 600 * (i + 1)));
  }
  return null;
}

const places = {};
let pages = 0;
// regular season weeks, then the postseason (conference title games fall in the last regular week)
const slates = [...Array.from({ length: 16 }, (_, i) => [2, i + 1]), [3, 1]];
for (const [type, week] of slates) {
  const sb = await get(
    `${SITE}/scoreboard?dates=${YEAR}&seasontype=${type}&week=${week}&groups=80&limit=500`,
  );
  pages += 1;
  for (const e of sb?.events ?? []) {
    const comp = e?.competitions?.[0];
    if (!comp) continue;
    const addr = comp.venue?.address;
    const location = [addr?.city, addr?.state ?? addr?.country].filter(Boolean).join(", ");
    const venue = String(comp.venue?.fullName ?? "");
    const note = String(comp.notes?.[0]?.headline ?? "");
    if (location || venue || note) places[String(e.id)] = [location, venue, note];
  }
}
await mkdir(OUT, { recursive: true });
await writeFile(join(OUT, `${YEAR}-places.json`), JSON.stringify(places));
console.log(`cfb ${YEAR}: ${Object.keys(places).length} games with a place (${pages} scoreboards)`);
