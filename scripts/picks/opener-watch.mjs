#!/usr/bin/env node
/**
 * Waits for a new opening line: asks ESPN once a minute for today's and tomorrow's totals and spreads and exits as soon as a game that had none gets one, so the picks job can run right then instead of at
 * its next turn. One small free request per league and day; no odds requests.
 *
 *   node scripts/picks/opener-watch.mjs <state.json> <seconds to wait at most> [league...]      (default: nba cbb)
 *   prints "new nba cbb" (the leagues with a new line) or "none"
 */
import { readFile, writeFile } from "node:fs/promises";

const LEAGUES = {
  nba: ["basketball/nba", ""],
  cbb: ["basketball/mens-college-basketball", "&groups=50&limit=400"],
  wnba: ["basketball/wnba", ""],
  mlb: ["baseball/mlb", ""],
};
const EVERY = 60_000;
const etDay = (t) => new Date(t).toLocaleDateString("en-CA", { timeZone: "America/New_York" });

/** Ids of games not started yet that have a total or a spread. */
export function lined(scoreboard) {
  return (scoreboard?.events ?? [])
    .filter((e) => {
      const c = e.competitions?.[0];
      return (
        c?.status?.type?.state === "pre" &&
        (c.odds ?? []).some((o) => o && (o.overUnder != null || o.spread != null))
      );
    })
    .map((e) => String(e.id));
}

/** Leagues with a line that wasn't there before. A league seen for the first time only sets the baseline. */
export function fresh(before, now) {
  return Object.keys(now).filter((l) => before[l] && now[l].some((id) => !before[l].includes(id)));
}

async function look(leagues) {
  const out = {};
  for (const league of leagues.filter((l) => LEAGUES[l])) {
    const [path, more] = LEAGUES[league];
    const ids = [];
    let ok = true;
    for (const add of [0, 1]) {
      const day = etDay(Date.now() + add * 86_400_000).replace(/-/g, "");
      try {
        const r = await fetch(
          `https://site.api.espn.com/apis/site/v2/sports/${path}/scoreboard?dates=${day}${more}`,
          { signal: AbortSignal.timeout(15_000) },
        );
        if (!r.ok) throw new Error(String(r.status));
        ids.push(...lined(await r.json()));
      } catch {
        ok = false;
      }
    }
    // a failed look says nothing about what's missing
    if (ok) out[league] = ids;
  }
  return out;
}

async function main() {
  const [file, seconds, ...asked] = process.argv.slice(2);
  const leagues = asked.length ? asked : ["nba", "cbb"];
  const until = Date.now() + Number(seconds) * 1000;
  let state = await readFile(file, "utf8").then(JSON.parse, () => ({}));
  for (;;) {
    const now = await look(leagues);
    const found = fresh(state, now);
    // everything ever seen stays seen: a line that blinks out and back isn't an opener
    for (const [l, ids] of Object.entries(now))
      state[l] = [...new Set([...(state[l] ?? []), ...ids])].slice(-2000);
    await writeFile(file, JSON.stringify(state));
    if (found.length) return console.log(`new ${found.join(" ")}`);
    if (Date.now() + EVERY > until) return console.log("none");
    await new Promise((r) => setTimeout(r, EVERY));
  }
}

if (process.argv[1]?.endsWith("opener-watch.mjs"))
  main().catch((e) => {
    console.error(e);
    console.log("none");
  });
