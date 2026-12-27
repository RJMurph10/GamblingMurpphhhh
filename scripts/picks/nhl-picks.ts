/**
 * NHL ★ picks at the opener (GitHub Actions, nba-picks.yml): the site's v2 model on ESPN's live schedule,
 * with goalie and shot inputs from the player index. A ★ is the model's moneyline side when its win
 * chance beats DraftKings' no-vig OPENING moneyline by more than 6 points: the rule that went +148u,
 * +6.1% over 15 walk-forward seasons (src/data/nhl/nhl-history.ts; the close moved toward the pick 74%
 * of the time). It doesn't beat the closing line, so the price that counts is the one when it's logged.
 *
 *   npx tsx scripts/picks/nhl-picks.ts <out-dir>      (out-dir = the picks folder on props-site)
 *   NTFY_TOPIC=...   optional phone alert for new ★ picks (ntfy.sh)
 *
 * Also logged, tag "rested" and best false: the home team when it had a day off and the visitor played yesterday
 * (research/moneyline/README.md). It's tracked: the site gives it a ★ once it's ahead on 50 of these picks.
 *
 * <out-dir>/nhl/<ET day>.json: { day, updated, picks: [{ id, game, tip, market: "moneyline", pick,
 *   line (= the price logged, American), price, openHome, openAway, model, edge, best, tag, firstSeen,
 *   latest, latestAt, lastSeen }] }. A pick keeps the price it was first logged at; later runs only
 *   update `latest` (that side's current price). grade-picks.mjs grades it at `price`.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { canonAbbr, etDayKey, type NhlGame } from "../../src/lib/nhl/nhl";
import { noVigProb } from "../../src/lib/nhl/nhl-model";
import {
  TRACK_EDGE,
  inputsFromPlayerIndex,
  projectGameV2,
  restDays,
} from "../../src/lib/nhl/nhl-model-v2";
import { fetchNhlPlayerIndex, fetchNhlSchedule } from "../../src/lib/nhl/nhl.server";

const OUT = process.argv[2] ?? "picks";
const TOPIC = process.env.NTFY_TOPIC ?? "";
const HOURS = 36;
const american = (n: number) => (n > 0 ? `+${n}` : String(n));

export interface NhlSaved {
  id: string;
  game: string;
  tip: string;
  market: "moneyline";
  pick: string;
  line: number;
  price: number;
  openHome: number;
  openAway: number;
  model: number | null;
  edge: number | null;
  best: boolean;
  tag: "star" | "rested";
  firstSeen: string;
  latest: number | null;
  latestAt: string;
  lastSeen: string;
  alerted?: boolean;
}

/** The ★ pick for one game, or null: model win chance vs the no-vig opening moneyline. */
export function nhlStar(g: NhlGame, pHome: number, stamp: string): NhlSaved | null {
  const o = g.odds;
  const oh = o?.open?.mlHome ?? o?.mlHome;
  const oa = o?.open?.mlAway ?? o?.mlAway;
  if (oh == null || oa == null) return null;
  const edge = pHome - noVigProb(oh, oa);
  if (Math.abs(edge) <= TRACK_EDGE) return null;
  const home = edge > 0;
  const side = home ? g.home : g.away;
  // the price you could bet when the pick went out (the current one; the opener if that's all there is)
  const price = (home ? o?.mlHome : o?.mlAway) ?? (home ? oh : oa);
  return {
    id: `${g.id}-ml`,
    game: `${g.away.team.abbr} @ ${g.home.team.abbr}`,
    tip: g.date,
    market: "moneyline",
    pick: `${side.team.abbr} ML`,
    line: price,
    price,
    openHome: oh,
    openAway: oa,
    model: Math.round((home ? pHome : 1 - pHome) * 1000) / 1000,
    edge: Math.round(Math.abs(edge) * 1000) / 1000,
    best: true,
    tag: "star",
    firstSeen: stamp,
    latest: price,
    latestAt: stamp,
    lastSeen: stamp,
  };
}

/** Tracked: a home team with a day off or more, against a visitor that played yesterday. Regular season only. */
export function nhlRest(
  g: NhlGame,
  games: NhlGame[],
  pHome: number | null,
  stamp: string,
): NhlSaved | null {
  if (g.part !== "reg") return null;
  const home = canonAbbr(g.home.team.abbr);
  const away = canonAbbr(g.away.team.abbr);
  if (restDays(games, g, away) !== 0 || restDays(games, g, home) < 1) return null;
  const price = g.odds?.mlHome ?? g.odds?.open?.mlHome;
  const other = g.odds?.mlAway ?? g.odds?.open?.mlAway;
  if (price == null || other == null) return null;
  return {
    id: `${g.id}-rest`,
    game: `${g.away.team.abbr} @ ${g.home.team.abbr}`,
    tip: g.date,
    market: "moneyline",
    pick: `${g.home.team.abbr} ML`,
    line: price,
    price,
    openHome: g.odds?.open?.mlHome ?? price,
    openAway: g.odds?.open?.mlAway ?? other,
    model: pHome === null ? null : Math.round(pHome * 1000) / 1000,
    edge: null,
    best: false,
    tag: "rested",
    firstSeen: stamp,
    latest: price,
    latestAt: stamp,
    lastSeen: stamp,
  };
}

async function main() {
  const [games, index] = await Promise.all([
    fetchNhlSchedule(),
    fetchNhlPlayerIndex().catch(() => undefined),
  ]);
  const inputs = index ? inputsFromPlayerIndex(index) : null;
  const now = Date.now();
  const stamp = new Date().toISOString();
  const byDay = new Map<string, NhlSaved[]>();
  const upcoming = games.filter(
    (g) =>
      g.status === "scheduled" &&
      (g.part === "reg" || g.part === "post") &&
      Date.parse(g.date) - now < HOURS * 3_600_000 &&
      Date.parse(g.date) > now,
  );
  for (const g of upcoming) {
    const p = projectGameV2(g, games, inputs);
    const found = [
      p.ok ? nhlStar(g, p.pHome, stamp) : null,
      nhlRest(g, games, p.ok ? p.pHome : null, stamp),
    ].filter((x) => x !== null);
    if (!found.length) continue;
    const day = etDayKey(g.date);
    byDay.set(day, [...(byDay.get(day) ?? []), ...found]);
  }
  console.log(
    `${upcoming.length} NHL games in the next ${HOURS} h; ${[...byDay.values()].flat().length} picks`,
  );
  await mkdir(join(OUT, "nhl"), { recursive: true });
  const fresh: NhlSaved[] = [];
  // days already on file get `latest` refreshed even when no pick is new
  const days = new Set([...byDay.keys(), ...upcoming.map((g) => etDayKey(g.date))]);
  for (const day of days) {
    const found = byDay.get(day) ?? [];
    const file = join(OUT, "nhl", `${day}.json`);
    let saved: NhlSaved[] = [];
    try {
      saved = JSON.parse(await readFile(file, "utf8")).picks ?? [];
    } catch {
      // first ★ of the day
    }
    if (!saved.length && !found.length) continue;
    const byId = new Map(saved.map((p) => [p.id, p]));
    for (const p of found) {
      const old = byId.get(p.id);
      if (old) {
        old.lastSeen = stamp; // still a ★ now
      } else {
        byId.set(p.id, p);
        if (p.best) fresh.push(p); // alerts: ★ only
      }
    }
    // where each logged side's price is now (closing-line value)
    for (const p of byId.values()) {
      const g = upcoming.find((x) => p.id === `${x.id}-ml` || p.id === `${x.id}-rest`);
      if (!g) continue;
      const homePick = p.pick.startsWith(g.home.team.abbr);
      const now = homePick ? g.odds?.mlHome : g.odds?.mlAway;
      if (now != null) {
        p.latest = now;
        p.latestAt = stamp;
      }
    }
    const picks = [...byId.values()].sort(
      (a, b) => a.tip.localeCompare(b.tip) || a.id.localeCompare(b.id),
    );
    await writeFile(file, JSON.stringify({ day, updated: stamp, picks }, null, 1));
    console.log(`${day}: ${picks.length} picks on file`);
  }
  if (!fresh.length) return console.log("no new ★ picks");
  const lines = fresh.map(
    (p) =>
      `★ ${p.pick} ${american(p.price)} · ${p.game} (model ${((p.model ?? 0) * 100).toFixed(0)}%, +${((p.edge ?? 0) * 100).toFixed(1)} vs opener)`,
  );
  console.log(lines.join("\n"));
  if (!TOPIC) return;
  const res = await fetch(`https://ntfy.sh/${encodeURIComponent(TOPIC)}`, {
    method: "POST",
    headers: { Title: `NHL ★: ${fresh.length} new`, Tags: "ice_hockey", Priority: "high" },
    body: `${lines.join("\n")}\nThe edge is against the opener: bet early.`,
  });
  console.log(`ntfy: ${res.status}`);
}

if (import.meta.url === `file://${process.argv[1]}`)
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
