/**
 * MLB ★ unders at the opening total (GitHub Actions, mlb-picks.yml, March to October): the site's run
 * projection (team ratings, the probable starters' ERA, park) × the game-day factors (NWS first-pitch
 * forecast: temperature and wind out/in/across, much stronger at Wrigley; day game after a night game).
 * A ★ is an under when the model's chance of it at the OPENING total is 8+ points over 50%
 * (mlbTotalStars). Replay of this exact code at DraftKings' opening totals with recorded weather:
 * 2024 201-166 +15.0u (+4.1%), 2025 (to Aug 16) 295-245 +19.5u (+3.6%); research model 2021-25
 * +5.4%, every season. It doesn't hold at the close: bet early.
 *
 *   npx tsx scripts/picks/mlb-picks.ts <out-dir>      (out-dir = the picks folder on props-site)
 * Also two ★ unders with their own rules (src/lib/mlb/spots.ts): a new home starter in a day game after a night game,
 * and wind blowing in at Wrigley from June on.
 *   NTFY_TOPIC=...   optional phone alert for new ★ picks (ntfy.sh)
 *
 * <out-dir>/mlb/<ET day>.json: { day, updated, picks: [{ id, game, tip, market: "total", pick, line
 *   (= the total on the board when logged), open, model, edge, best, tag, note, firstSeen, latest, latestAt, lastSeen }] }.
 *   A pick keeps the total it was logged at; later runs update `latest` and `lastSeen`.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { etDayKey } from "../../src/lib/mlb/mlb";
import { mlbTotalStars, UNDER_STAR_BEFORE, type MlbTotalStar } from "../../src/lib/mlb/mlb-model";
import { fetchMlbSchedule } from "../../src/lib/mlb/mlb.server";
import { mlbSpots, type MlbSpot, type SpotTag } from "../../src/lib/mlb/spots";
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
  /** The under's price when logged (the two pitching and wind rules). */
  price?: number;
  /** False from the 2027 season: the rule is tracked, not a ★. */
  best: boolean;
  tag: "star" | "under" | SpotTag;
  note: string;
  firstSeen: string;
  latest: number | null;
  latestAt: string;
  lastSeen: string;
}

export function savedFrom(s: MlbTotalStar, stamp: string): MlbSaved {
  const g = s.game;
  // the number that can be bet right now; the rule picks off the opener, kept beside it
  const line = s.now ?? s.open;
  return {
    id: `${g.id}-total`,
    game: `${g.away.team.abbr} @ ${g.home.team.abbr}`,
    tip: g.date,
    market: "total",
    pick: `Under ${line}`,
    line,
    open: s.open,
    model: Math.round(s.model * 100) / 100,
    edge: Math.round((s.pUnder - 0.5) * 1000) / 1000,
    best: s.game.date < UNDER_STAR_BEFORE,
    tag: s.game.date < UNDER_STAR_BEFORE ? "star" : "under",
    note: s.why.join(" · "),
    firstSeen: stamp,
    latest: s.now,
    latestAt: stamp,
    lastSeen: stamp,
  };
}

/** A ★ under from the new-starter or Wrigley rule (src/lib/mlb/spots.ts), at the total and price on the board now. */
export function savedSpot({ game: g, tag, line, price, note }: MlbSpot, stamp: string): MlbSaved {
  return {
    id: `${g.id}-${tag}`,
    game: `${g.away.team.abbr} @ ${g.home.team.abbr}`,
    tip: g.date,
    market: "total",
    pick: `Under ${line}`,
    line,
    open: g.odds?.open?.total ?? line,
    model: null,
    edge: null,
    price,
    best: true,
    tag,
    note,
    firstSeen: stamp,
    latest: line,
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
  const stars = mlbTotalStars(games, weather, now, true).filter((s) =>
    upcoming.some((g) => g.id === s.game.id),
  );
  const { state } = await loadPens(join(OUT, ".."));
  const spots = mlbSpots(upcoming, weather, state, now, games);
  console.log(
    `${upcoming.length} MLB games in the next ${HOURS} h; ${stars.length} tracked unders, ${spots.length} ★ unders`,
  );
  await mkdir(join(OUT, "mlb"), { recursive: true });
  const byDay = new Map<string, MlbSaved[]>();
  for (const p of [
    ...spots.map((s) => savedSpot(s, stamp)),
    ...stars.map((s) => savedFrom(s, stamp)),
  ]) {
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
      const old =
        byId.get(p.id) ??
        (p.best ? saved.find((x) => x.best && x.id.split("-")[0] === p.id.split("-")[0]) : null);
      if (old) old.lastSeen = stamp;
      else {
        byId.set(p.id, p);
        fresh.push(p);
      }
    }
    for (const p of byId.values()) {
      const g = upcoming.find((x) => x.id === p.id.split("-")[0]);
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
