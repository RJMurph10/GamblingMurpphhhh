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
 * Also logged and tracked, best false, from the shot-quality model (scripts/model-props/nhl_games.py, shot-model.json;
 * research/nhl/shot_quality): tag "both", the moneyline side both models like by 5+ points, and tag "shots-total", an over
 * or under worth 5%+. Regular season, both teams 10+ games in, only while the opening number still stands.
 *
 * <out-dir>/nhl/<ET day>.json: { day, updated, picks: [{ id, game, tip, market: "moneyline" | "total", pick,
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
  market: "moneyline" | "total";
  pick: string;
  line: number;
  price: number;
  openHome?: number;
  openAway?: number;
  model: number | null;
  edge: number | null;
  best: boolean;
  tag: "star" | "rested" | "both" | "shots-total";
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

export interface ShotGame {
  id: string;
  /** The game's Eastern date. */
  day: string;
  start: string;
  home: string;
  away: string;
  /** Home win chance: shot quality, and goals, shots, goalies and rest alone. */
  win: number;
  plain: number;
  /** Expected goals in the game; a shootout winner counts as one, as it does for the bet. */
  goals: number;
  /** Games played by the team that has played fewer. */
  played: number;
  playoff: boolean;
}
export const BOTH_EDGE = 0.05;
export const TOTAL_EDGE = 0.05;
export const MIN_PLAYED = 10;
/** The model's share of the total's chance; the rest is the price's. */
const TOTAL_WEIGHT = 0.8;

const logit = (p: number) => Math.log(p / (1 - p));
const payout = (a: number) => (a > 0 ? a / 100 : 100 / -a);
/** Chance of `k` goals or fewer. */
const atMost = (k: number, mean: number) => {
  let term = Math.exp(-mean);
  let sum = k < 0 ? 0 : term;
  for (let i = 1; i <= k; i++) sum += term *= mean / i;
  return sum;
};

/** What 1 unit on each side of a total is expected to return. */
export function totalValue(line: number, over: number, under: number, goals: number) {
  const o = 1 - atMost(Math.floor(line), goals);
  const u = atMost(Math.ceil(line) - 1, goals);
  const price = logit(noVigProb(over, under));
  const f = 1 / (1 + Math.exp(-(price + TOTAL_WEIGHT * (logit(o / (o + u)) - price))));
  return {
    over: (o + u) * (f * (1 + payout(over)) - 1),
    under: (o + u) * ((1 - f) * (1 + payout(under)) - 1),
  };
}

/** The shot-quality model's picks on one game. */
export function shotPicks(g: NhlGame, m: ShotGame | undefined, stamp: string): NhlSaved[] {
  const o = g.odds;
  if (!m || !o || g.part !== "reg" || m.playoff || m.played < MIN_PLAYED) return [];
  const base = {
    game: `${g.away.team.abbr} @ ${g.home.team.abbr}`,
    tip: g.date,
    best: false,
    firstSeen: stamp,
    latestAt: stamp,
    lastSeen: stamp,
  };
  const out: NhlSaved[] = [];
  const { mlHome: h, mlAway: a } = o;
  if (h != null && a != null) {
    const openHome = o.open?.mlHome ?? h;
    const openAway = o.open?.mlAway ?? a;
    // over the opener, and still over the price now
    const edges = [noVigProb(openHome, openAway), noVigProb(h, a)].flatMap((p) => [
      m.win - p,
      m.plain - p,
    ]);
    const home = edges.every((e) => e > BOTH_EDGE);
    if (home || edges.every((e) => e < -BOTH_EDGE)) {
      const price = home ? h : a;
      out.push({
        ...base,
        id: `${g.id}-both`,
        market: "moneyline",
        pick: `${(home ? g.home : g.away).team.abbr} ML`,
        line: price,
        price,
        openHome,
        openAway,
        model: Math.round((home ? m.win : 1 - m.win) * 1000) / 1000,
        edge: Math.round(Math.min(...edges.map(Math.abs)) * 1000) / 1000,
        tag: "both",
        latest: price,
      });
    }
  }
  const { total, overOdds, underOdds } = o;
  const opened = o.open?.total ?? total;
  if (total != null && total === opened && overOdds && underOdds) {
    const v = totalValue(total, overOdds, underOdds, m.goals);
    const over = v.over > v.under;
    const edge = Math.max(v.over, v.under);
    if (edge > TOTAL_EDGE)
      out.push({
        ...base,
        id: `${g.id}-shots-total`,
        market: "total",
        pick: `${over ? "Over" : "Under"} ${total}`,
        line: total,
        price: over ? overOdds : underOdds,
        model: Math.round(m.goals * 100) / 100,
        edge: Math.round(edge * 1000) / 1000,
        tag: "shots-total",
        latest: total,
      });
  }
  return out;
}

/** The shot model's games by "<ET day>|<away> @ <home>"; none when its file is missing or over a day and a half old. */
export function shotGames(
  file: { updated: string; games: ShotGame[] } | null,
  now: number,
): Map<string, ShotGame> {
  if (!file || now - Date.parse(file.updated) > 36 * 3_600_000) return new Map();
  return new Map(
    file.games.map((x) => [`${x.day}|${canonAbbr(x.away)} @ ${canonAbbr(x.home)}`, x]),
  );
}
const shotKey = (g: NhlGame) =>
  `${etDayKey(g.date)}|${canonAbbr(g.away.team.abbr)} @ ${canonAbbr(g.home.team.abbr)}`;

async function main() {
  const [games, index] = await Promise.all([
    fetchNhlSchedule(),
    fetchNhlPlayerIndex().catch(() => undefined),
  ]);
  const shots = shotGames(
    await readFile(join(OUT, "..", "nhl", "shot-model.json"), "utf8")
      .then((t) => JSON.parse(t))
      .catch(() => null),
    Date.now(),
  );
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
      ...shotPicks(g, shots.get(shotKey(g)), stamp),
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
      const g = upcoming.find((x) => p.id.startsWith(`${x.id}-`));
      if (!g) continue;
      if (p.market === "total") {
        if (g.odds?.total != null) {
          p.latest = g.odds.total;
          p.latestAt = stamp;
        }
        continue;
      }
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
