/**
 * MLB ★ unders (GitHub Actions, mlb-picks.yml, March to October), three rules from src/lib/mlb/spots.ts:
 *   model-under   the totals model's unders worth 2%+ (mlb-totals.ts prices each game first), by day or when the older run
 *                 projection agrees: 878-597, +200.1u at DraftKings' opening totals 2021-26 with recorded weather, from ten days into each season, every
 *                 season up. Half a run worse and it loses: bet early.
 *   new-starter   a new home starter in a day game after a night game
 *   wrigley-in    wind blowing in at Wrigley, June on
 *
 *   npx tsx scripts/picks/mlb-picks.ts <out-dir>      (out-dir = the picks folder on props-site)
 *   NTFY_TOPIC=...   optional phone alert for new picks (ntfy.sh)
 *
 * <out-dir>/mlb/<ET day>.json: { day, updated, picks: [{ id, game, tip, market: "total", pick, line, price, open, model,
 *   edge, best, tag, note, firstSeen, latest, latestAt, lastSeen }] }. One under a game, at the total and price it was logged
 *   at; later runs update `latest` and `lastSeen`.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { etDayKey } from "../../src/lib/mlb/mlb";
import { mlbUnderChances } from "../../src/lib/mlb/mlb-model";
import { fetchMlbSchedule } from "../../src/lib/mlb/mlb.server";
import type { TrackedTotals } from "../../src/lib/mlb/open-totals";
import { mlbSpots, modelUnders, type MlbSpot, type SpotTag } from "../../src/lib/mlb/spots";
import { fetchMlbWeather } from "../../src/lib/mlb/weather.server";
import { loadPens } from "./mlb-pens";

const OUT = process.argv[2] ?? "picks";
const TOPIC = process.env.NTFY_TOPIC ?? "";
const HOURS = 36;

export interface MlbSaved {
  id: string;
  game: string;
  tip: string;
  market: "total";
  pick: string;
  line: number;
  open: number;
  model: number | null;
  edge: number | null;
  price: number;
  best: boolean;
  tag: SpotTag;
  note: string;
  firstSeen: string;
  latest: number | null;
  latestAt: string;
  lastSeen: string;
}

/** A ★ under at the total and price it can be bet at now. */
export function savedSpot(spot: MlbSpot, stamp: string): MlbSaved {
  const { game: g, tag, line, price, note } = spot;
  return {
    id: `${g.id}-${tag}`,
    game: `${g.away.team.abbr} @ ${g.home.team.abbr}`,
    tip: g.date,
    market: "total",
    pick: `Under ${line}`,
    line,
    open: g.odds?.open?.total ?? line,
    model: spot.model ?? null,
    edge: spot.edge ?? null,
    price,
    best: true,
    tag,
    note,
    firstSeen: stamp,
    latest: g.odds?.total ?? line,
    latestAt: stamp,
    lastSeen: stamp,
  };
}

async function main() {
  const games = await fetchMlbSchedule();
  const now = Date.now();
  const upcoming = games.filter(
    (g) =>
      g.status === "scheduled" &&
      Date.parse(g.date) > now &&
      Date.parse(g.date) - now < HOURS * 3_600_000,
  );
  if (!upcoming.length) return console.log("no MLB games in the next 36 h");
  const weather = await fetchMlbWeather(
    upcoming.map((g) => ({ id: g.id, date: g.date, home: g.home.team.abbr })),
  ).catch(() => ({}));
  const stamp = new Date().toISOString();
  const { state } = await loadPens(join(OUT, ".."));
  const year = etDayKey(stamp).slice(0, 4);
  const totals = await readFile(join(OUT, "mlb-totals", `season-${year}.json`), "utf8").then(
    (t) => JSON.parse(t) as TrackedTotals,
    () => null,
  );
  const spots = [
    ...mlbSpots(upcoming, weather, state, now, games),
    ...modelUnders(upcoming, totals?.picks ?? [], mlbUnderChances(games, weather, now), now, games),
  ];
  console.log(`${upcoming.length} MLB games in the next ${HOURS} h; ${spots.length} ★ unders`);
  await mkdir(join(OUT, "mlb"), { recursive: true });
  const byDay = new Map<string, MlbSaved[]>();
  for (const p of spots.map((s) => savedSpot(s, stamp))) {
    const day = etDayKey(p.tip);
    byDay.set(day, [...(byDay.get(day) ?? []), p]);
  }
  const fresh: MlbSaved[] = [];
  const days = new Set([...byDay.keys(), ...upcoming.map((g) => etDayKey(g.date))]);
  for (const day of days) {
    const found = byDay.get(day) ?? [];
    const file = join(OUT, "mlb", `${day}.json`);
    let saved: MlbSaved[] = [];
    try {
      saved = JSON.parse(await readFile(file, "utf8")).picks ?? [];
    } catch {
      // first ★ of the day
    }
    if (!saved.length && !found.length) continue;
    const byId = new Map(saved.map((p) => [p.id, p]));
    for (const p of found) {
      // one ★ under a game, whichever rule came first
      if ([...byId.values()].some((x) => x.id.split("-")[0] === p.id.split("-")[0])) continue;
      byId.set(p.id, p);
      fresh.push(p);
    }
    for (const p of byId.values()) {
      const g = upcoming.find((x) => x.id === p.id.split("-")[0]);
      // a posted bet stands: the total dropping (our way) or a new forecast doesn't take it back
      if (g) p.lastSeen = stamp;
      if (g?.odds?.total != null) {
        p.latest = g.odds.total;
        p.latestAt = stamp;
      }
    }
    const picks = [...byId.values()].sort(
      (a, b) => a.tip.localeCompare(b.tip) || a.id.localeCompare(b.id),
    );
    await writeFile(file, JSON.stringify({ day, updated: stamp, picks }, null, 1));
    console.log(`${day}: ${picks.length} ★ on file`);
  }
  if (!fresh.length) return console.log("no new ★ picks");
  const lines = fresh.map(
    (p) =>
      `${p.best ? "★ " : ""}${p.pick} · ${p.game} (opened ${p.open}${p.model === null ? "" : `, model ${p.model} runs`}; ${p.note})`,
  );
  console.log(lines.join("\n"));
  if (!TOPIC) return;
  const res = await fetch(`https://ntfy.sh/${encodeURIComponent(TOPIC)}`, {
    method: "POST",
    headers: {
      Title: `MLB unders: ${fresh.length} new`,
      Tags: "baseball",
      Priority: "high",
    },
    body: `${lines.join("\n")}\nThe edge is at the opener: bet early.`,
  });
  console.log(`ntfy: ${res.status}`);
}

if (import.meta.url === `file://${process.argv[1]}`)
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
