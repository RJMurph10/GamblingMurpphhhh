#!/usr/bin/env node
/**
 * The AP ranks both teams had in every game of a past college basketball season, from ESPN's daily
 * scoreboards (each game keeps the rank shown when it was played). Writes <label>-ranks.json next to the
 * season file on the cbb-history / wcbb-history branch: { gameId: [homeRank, awayRank] } (0 = unranked;
 * games with neither team ranked are left out). Scoreboards only: one request a day.
 * Runs in .github/workflows/college-hoops-ranks.yml.
 *
 *   node scripts/cbb/export-ranks.mjs 2025 out [--league wcbb]   → out/2025-26-ranks.json
 */
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const args = process.argv.slice(2);
const YEAR = Number(args[0]);
const OUT = args[1] ?? "out";
const li = args.indexOf("--league");
const LEAGUE = li >= 0 ? args[li + 1] : "cbb";
const ESPN_LEAGUE = { cbb: "mens-college-basketball", wcbb: "womens-college-basketball" }[LEAGUE];
if (!ESPN_LEAGUE || !Number.isFinite(YEAR)) throw new Error("usage: export-ranks.mjs <year> <out> [--league wcbb]");
const SITE = `https://site.api.espn.com/apis/site/v2/sports/basketball/${ESPN_LEAGUE}`;
const LABEL = `${YEAR}-${String(YEAR + 1).slice(2)}`;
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

const rankOf = (c) => {
  const r = Number(c?.curatedRank?.current);
  return r >= 1 && r <= 25 ? r : 0;
};

const ranks = {};
const start = Date.UTC(YEAR, 10, 1);
const end = Math.min(Date.now(), Date.UTC(YEAR + 1, 3, 12));
let days = 0;
for (let t = start; t <= end; t += 86_400_000) {
  const day = new Date(t).toISOString().slice(0, 10).replace(/-/g, "");
  const sb = await get(`${SITE}/scoreboard?dates=${day}&groups=50&limit=1000`);
  days += 1;
  for (const e of sb?.events ?? []) {
    const comp = e?.competitions?.[0];
    if (!comp?.status?.type?.completed) continue;
    const h = comp.competitors?.find((c) => c.homeAway === "home");
    const a = comp.competitors?.find((c) => c.homeAway === "away");
    const hr = rankOf(h);
    const ar = rankOf(a);
    if (hr || ar) ranks[String(e.id)] = [hr, ar];
  }
}
await mkdir(OUT, { recursive: true });
await writeFile(join(OUT, `${LABEL}-ranks.json`), JSON.stringify(ranks));
console.log(`${LEAGUE} ${LABEL}: ${Object.keys(ranks).length} games with a ranked team (${days} days)`);
