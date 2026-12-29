/**
 * Bullpen grades and career starts for the MLB pitching rules (src/lib/mlb/spots.ts), run by mlb-picks.yml before the picks.
 * Adds every finished regular-season game's box score once, then lists the upcoming day games where a starter's earned
 * runs under qualifies. Starts from mlb-pens-seed.json (end of the 2026 season).
 *
 *   npx tsx scripts/picks/mlb-pens.ts <site-dir>      (props-site; writes mlb/pens.json)
 *
 * mlb/pens.json: { updated, state, games: { <ESPN id>: { total, good: ["TOR", ...] } } }
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { isNight } from "../../src/lib/mlb/game-day";
import type { MlbGame } from "../../src/lib/mlb/mlb";
import { fetchMlbGameDetail, fetchMlbSchedule } from "../../src/lib/mlb/mlb.server";
import { closingTotal } from "../../src/lib/mlb/open-totals";
import {
  addPitching,
  GOOD_PEN_TOTAL,
  isNewStarter,
  penGrades,
  pitchingBox,
  type PenState,
} from "../../src/lib/mlb/spots";

export interface PensFile {
  updated: string;
  state: PenState;
  games: Record<string, { total: number; good: string[] }>;
}
const HERE = dirname(fileURLToPath(import.meta.url));
/** Box scores read in one run, at most: a full day is 15 to 18 games. */
const PER_RUN = 60;

/** Null only when the file isn't there: a damaged one must stop the job, not restart it. */
export async function loadPens(site: string): Promise<PensFile> {
  const text = await readFile(join(site, "mlb", "pens.json"), "utf8").catch((e) => {
    if (e.code === "ENOENT") return null;
    throw e;
  });
  if (text) return JSON.parse(text);
  const seed = JSON.parse(await readFile(join(HERE, "mlb-pens-seed.json"), "utf8")) as PenState;
  return { updated: "", state: seed, games: {} };
}

/** Upcoming day games at a total of 8.5 or lower (its price counted) and the teams with a better-than-average bullpen. */
export function goodPens(games: MlbGame[], state: PenState, now: number): PensFile["games"] {
  const grade = penGrades(state.teams);
  const out: PensFile["games"] = {};
  for (const g of games) {
    const o = g.odds;
    const start = Date.parse(g.date);
    if (g.status !== "scheduled" || g.part !== "reg" || start <= now || start - now > 36 * 3.6e6)
      continue;
    if (isNight(g) || o?.total == null) continue;
    const total = closingTotal(o.total, o.overOdds ?? -110, o.underOdds ?? -110);
    // a new starter (10 or fewer career starts) went 28-29 in this spot
    const good = [g.away, g.home]
      .filter((s) => (grade[s.team.abbr] ?? 0) < 0)
      .filter((s) => !s.probable?.name || !isNewStarter(state, s.probable.name))
      .map((s) => s.team.abbr);
    if (total <= GOOD_PEN_TOTAL && good.length)
      out[g.id] = { total: Math.round(total * 100) / 100, good };
  }
  return out;
}

async function main() {
  const site = process.argv[2] ?? "props-site";
  const file = await loadPens(site);
  const { state } = file;
  const games = await fetchMlbSchedule();
  const done = new Set(state.done);
  const todo = games
    .filter(
      (g) =>
        g.status === "final" &&
        g.part === "reg" &&
        !done.has(g.id) &&
        // the seed already holds its own season
        (g.date.slice(0, 4) > state.season || state.done.length > 0),
    )
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, PER_RUN);
  let added = 0;
  for (const g of todo) {
    const d = await fetchMlbGameDetail(g.id).catch(() => null);
    const box = d && pitchingBox(d, g.date.slice(0, 4));
    // in order: a game that isn't readable yet is tried again next run, and after three days left out
    if (!box) {
      if (Date.now() - Date.parse(g.date) > 3 * 86_400_000) state.done.push(g.id);
      console.log(`::warning::no pitching lines yet for ${g.id}`);
      continue;
    }
    if (addPitching(state, box)) added++;
  }
  const now = Date.now();
  const next = goodPens(games, state, now);
  // nothing new: leave the file alone, so the branch doesn't get a commit every ten minutes
  const same = !added && JSON.stringify(next) === JSON.stringify(file.games);
  if (same) return console.log("bullpens: nothing new");
  for (const t of Object.keys(state.teams))
    state.teams[t] = state.teams[t].map(
      (x) => Math.round(x * 1000) / 1000,
    ) as PenState["teams"][string];
  const out: PensFile = { updated: new Date(now).toISOString(), state, games: next };
  await mkdir(join(site, "mlb"), { recursive: true });
  await writeFile(join(site, "mlb", "pens.json"), JSON.stringify(out));
  console.log(
    `bullpens: ${added} games added, ${Object.keys(next).length} upcoming day games qualify`,
  );
}

if (import.meta.url === `file://${process.argv[1]}`)
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
