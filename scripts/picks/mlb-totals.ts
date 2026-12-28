/**
 * The tracked MLB totals model (src/lib/mlb/open-totals.ts), run by mlb-picks.yml March to October.
 * Prices each regular-season game ONCE, the first time its total, both prices, both starters and a forecast
 * are all posted, and logs a pick when a side is worth 2%+. Also keeps the ledger the ratings learn from.
 *
 *   npx tsx scripts/picks/mlb-totals.ts <out-dir>      (out-dir = the picks folder on props-site)
 *
 * <out-dir>/mlb-totals/ledger.json       { rows, open }: finished games with their last pre-game line, starters
 *                                        and forecast, and the same for games not finished yet
 * <out-dir>/mlb-totals/season-<year>.json { updated, checked, picks }
 * The first run starts from mlb-totals-seed.json (the 2026 season).
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { MlbGame } from "../../src/lib/mlb/mlb";
import { etDayKey } from "../../src/lib/mlb/mlb";
import type { GameWeather } from "../../src/lib/mlb/game-day";
import {
  callTotal,
  closingTotal,
  gradeTotal,
  noVig,
  OPEN_TOTAL_MIN_EV,
  totalRatings,
  weatherTerms,
  type TotalsRow,
  type TrackedTotals,
  type WeatherTerms,
} from "../../src/lib/mlb/open-totals";

const HOURS = 36;
const KEEP_DAYS = 425;

export type Packed = [
  string,
  string,
  string,
  string,
  string,
  string,
  number,
  number,
  ...WeatherTerms,
];
export interface Ledger {
  rows: TotalsRow[];
  /** Games not finished yet, as last seen before first pitch. */
  open: Record<string, TotalsRow>;
}
export const unpack = (p: Packed): TotalsRow => ({
  id: p[0],
  date: p[1],
  away: p[2],
  home: p[3],
  awaySp: p[4],
  homeSp: p[5],
  total: p[6],
  pHome: p[7],
  weather: p.slice(8) as WeatherTerms,
});
const r3 = (x: number) => Math.round(x * 1000) / 1000;
export const pack = (r: TotalsRow): Packed => [
  r.id,
  r.date,
  r.away,
  r.home,
  r.awaySp,
  r.homeSp,
  r3(r.total),
  r3(r.pHome),
  ...(r.weather.map(r3) as WeatherTerms),
];

/** A game as the ratings would store it, or null until every piece is posted. */
export function readyRow(g: MlbGame, w: GameWeather | null | undefined): TotalsRow | null {
  const o = g.odds;
  const weather = weatherTerms(g.home.team.abbr, w);
  const awaySp = g.away.probable?.id;
  const homeSp = g.home.probable?.id;
  if (!weather || !awaySp || !homeSp || !o) return null;
  if (o.total == null || !o.overOdds || !o.underOdds || !o.mlHome || !o.mlAway) return null;
  return {
    id: g.id,
    date: g.date,
    away: g.away.team.abbr,
    home: g.home.team.abbr,
    awaySp,
    homeSp,
    total: closingTotal(o.total, o.overOdds, o.underOdds),
    pHome: noVig(o.mlHome, o.mlAway),
    weather,
  };
}

/** One run: settles finished games, then prices the new ones. Changes `ledger` and `season`. */
export function update(
  ledger: Ledger,
  season: TrackedTotals,
  games: MlbGame[],
  weather: Record<string, GameWeather | null>,
  now: number,
) {
  const stamp = new Date(now).toISOString();
  const byId = new Map(games.map((g) => [g.id, g]));
  for (const id of Object.keys(ledger.open)) {
    const g = byId.get(id);
    if (g?.status === "final") ledger.rows.push(ledger.open[id]);
    if (g?.status === "final" || g?.status === "postponed") delete ledger.open[id];
  }
  ledger.rows = ledger.rows.filter((r) => now - Date.parse(r.date) < KEEP_DAYS * 86_400_000);
  for (const p of season.picks) {
    if (p.result) continue;
    const g = byId.get(p.id);
    if (g?.status === "postponed") p.result = "void";
    if (g?.status !== "final" || g.away.score === null || g.home.score === null) continue;
    p.score = [g.away.score, g.home.score];
    p.result = gradeTotal(p, p.score);
    p.close = g.odds?.total ?? p.close ?? null;
  }
  const added: TrackedTotals["picks"] = [];
  const raters = new Map<string, ReturnType<typeof totalRatings>>();
  for (const g of games) {
    const start = Date.parse(g.date);
    if (g.status !== "scheduled" || g.part !== "reg" || start <= now) continue;
    if (start - now > HOURS * 3_600_000) continue;
    const row = readyRow(g, weather[g.id]);
    if (!row) continue;
    const first = !ledger.open[g.id];
    ledger.open[g.id] = row;
    const old = season.picks.find((p) => p.id === g.id);
    if (old) old.close = g.odds!.total;
    if (!first) continue;
    const day = etDayKey(g.date);
    // from games before today, as tested
    if (!raters.has(day)) raters.set(day, totalRatings(ledger.rows, `${day}T09:00:00Z`));
    const rate = raters.get(day);
    if (!rate) continue;
    const o = g.odds!;
    const c = callTotal(rate(row), o.total!, o.overOdds!, o.underOdds!);
    season.checked += 1;
    if (c.ev <= OPEN_TOTAL_MIN_EV || old) continue;
    added.push({
      id: g.id,
      game: `${row.away} @ ${row.home}`,
      tip: g.date,
      side: c.side,
      line: o.total!,
      price: (c.side === "over" ? o.overOdds : o.underOdds)!,
      chance: r3(c.chance),
      ev: r3(c.ev),
      runs: Math.round(c.runs * 10) / 10,
      at: stamp,
      close: o.total!,
    });
  }
  season.picks.push(...added);
  season.picks.sort((a, b) => a.tip.localeCompare(b.tip) || a.id.localeCompare(b.id));
  season.updated = stamp;
  return added;
}

const lines = (rows: TotalsRow[]) => rows.map((r) => JSON.stringify(pack(r))).join(",\n");
/** Null only when the file isn't there: a damaged ledger must stop the job, not restart it. */
async function load<T>(file: string): Promise<T | null> {
  let text: string;
  try {
    text = await readFile(file, "utf8");
  } catch (e) {
    if ((e as { code?: string }).code === "ENOENT") return null;
    throw e;
  }
  return JSON.parse(text) as T;
}

async function main() {
  const { fetchMlbSchedule } = await import("../../src/lib/mlb/mlb.server");
  const { fetchMlbWeather } = await import("../../src/lib/mlb/weather.server");
  const dir = join(process.argv[2] ?? "picks", "mlb-totals");
  const now = Date.now();
  const file = join(dir, "ledger.json");
  const seed = join(dirname(fileURLToPath(import.meta.url)), "mlb-totals-seed.json");
  type Saved = { rows: Packed[]; open: Packed[] };
  const saved = (await load<Saved>(file)) ?? (await load<Saved>(seed));
  if (!saved) throw new Error("no ledger and no seed");
  const ledger: Ledger = {
    rows: saved.rows.map(unpack),
    open: Object.fromEntries(saved.open.map((p) => [p[0], unpack(p)])),
  };
  const games = await fetchMlbSchedule();
  if (!games.length) return console.log("no MLB schedule");
  const year = etDayKey(new Date(now).toISOString()).slice(0, 4);
  const out = join(dir, `season-${year}.json`);
  const season = (await load<TrackedTotals>(out)) ?? { updated: "", checked: 0, picks: [] };
  const soon = games.filter(
    (g) =>
      g.status === "scheduled" &&
      Date.parse(g.date) > now &&
      Date.parse(g.date) - now < HOURS * 3_600_000,
  );
  const weather = soon.length
    ? await fetchMlbWeather(
        soon.map((g) => ({ id: g.id, date: g.date, home: g.home.team.abbr })),
      ).catch(() => ({}))
    : {};
  const added = update(ledger, season, games, weather, now);
  await mkdir(dir, { recursive: true });
  await writeFile(
    file,
    `{"rows":[\n${lines(ledger.rows)}\n],"open":[\n${lines(Object.values(ledger.open))}\n]}\n`,
  );
  await writeFile(out, JSON.stringify(season, null, 1));
  console.log(
    `${soon.length} games ahead, ${ledger.rows.length} in the ledger, ${added.length} new tracked totals`,
  );
  for (const p of added) console.log(`${p.side} ${p.line} ${p.game} (${p.runs} runs)`);
}

if (import.meta.url === `file://${process.argv[1]}`)
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
