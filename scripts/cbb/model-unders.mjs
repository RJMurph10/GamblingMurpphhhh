#!/usr/bin/env node
/**
 * Men's college basketball: the projection model's unders on rebounds, assists and 3-pointers, tracked without a
 * star (owner, Dec 30, 2026). Only real under prices count, at whichever sportsbook gives the model the best return.
 *
 *   node scripts/cbb/model-unders.mjs --site props-site
 *
 * Reads the saved prop pulls (extra-lines/sgo-props/cbb), the projections (cbb/projections.json,
 * scripts/cbb/projections/project.py) and the box scores (cbb/box). Writes cbb/model-unders-<season>.json:
 *   posted  every pick, at the line, price and book when it first qualified, graded at them
 *   live    [wins, losses, pushes, units]
 * No requests.
 */
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { etDay } from "./build-cbb-props.mjs";
import { espnGame, playerLine, seasonLabel, teamScore } from "./grade-cbb-props.mjs";

export const MARKETS = {
  rebounds: "Rebounds",
  assists: "Assists",
  threePointersMade: "3-pointers",
};
/** Where each stat sits in a saved box score line. */
const AT = { Rebounds: 3, Assists: 4, "3-pointers": 5 };
export const MIN_EDGE = 0.05;
export const WORST_PRICE = -160;

const readJson = (f, d) =>
  readFile(f, "utf8").then(
    (t) => JSON.parse(t),
    () => d,
  );
const norm = (s) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+(jr|sr|ii|iii|iv|v)\.?$/, "")
    .replace(/[^a-z]/g, "");
const pays = (o) => (o < 0 ? 100 / -o : o / 100);
const round = (n, d) => Math.round(n * 10 ** d) / 10 ** d;

/** Chance of finishing under a line, pushes left out; dist = the chance of k or fewer (`under` in project.py). */
export function chanceUnder(dist, line) {
  const at = (k) => (k < 0 ? 0 : k < dist.length ? dist[k] : 1);
  const [lo, hi] = [at(Math.ceil(line) - 1), 1 - at(Math.floor(line))];
  return lo + hi ? lo / (lo + hi) : 0.5;
}

/** The last pull before tip-off of every game: Map(pull id → game with `at`). */
export function lastPulls(snaps) {
  const out = new Map();
  for (const s of [...snaps].sort((a, b) => a.at.localeCompare(b.at)))
    for (const g of s.games ?? [])
      if (Date.parse(s.at) < Date.parse(g.commence)) out.set(g.id, { ...g, at: s.at });
  return out;
}

/** The team abbreviation a sportsbook's name means. */
export function abbrOf(name, teams) {
  let best = [0.5, name];
  for (const t of Object.values(teams)) {
    const s = Math.max(teamScore(name, t[1] ?? ""), teamScore(name, t[2] ?? ""));
    if (s > best[0]) best = [s, t[0]];
  }
  return best[1];
}

export function build({ season, prev, pulls, projections, teams, finals, box, now = new Date() }) {
  const posted = new Map(
    (prev?.posted ?? []).map((p) => [`${p.pull}|${norm(p.player)}|${p.market}`, p]),
  );
  const known = new Map((projections?.players ?? []).map((p) => [`${p.g}|${norm(p.n)}`, p]));
  for (const g of pulls.values()) {
    if (!(Date.parse(g.commence) > now.getTime())) continue;
    const best = new Map();
    for (const [player, , stat, line, , price, book] of g.props) {
      const market = MARKETS[stat];
      const p = market && known.get(`${g.id}|${norm(player)}`);
      if (!p?.m[market] || price == null || price < WORST_PRICE) continue;
      const under = chanceUnder(p.m[market][1], line);
      const edge = under * (1 + pays(price)) - 1;
      const k = `${g.id}|${norm(player)}|${market}`;
      if (edge < MIN_EDGE || edge <= (best.get(k)?.model.edge ?? 0)) continue;
      best.set(k, {
        pull: g.id,
        date: g.commence,
        game: `${abbrOf(g.away, teams)} @ ${abbrOf(g.home, teams)}`,
        player,
        team: p.t,
        market,
        first: { at: now.toISOString(), line, under: price, book },
        model: { proj: round(p.m[market][0], 1), under: round(under, 3), edge: round(edge, 3) },
      });
    }
    // the first number a pick qualified at is the bet; later pulls don't move it
    for (const [k, b] of best) if (!posted.has(k)) posted.set(k, b);
  }
  for (const p of posted.values()) {
    const days = (now.getTime() - Date.parse(p.date)) / 86_400_000;
    if (p.result || days < 0) continue;
    const g = pulls.get(p.pull);
    const m = g && espnGame(g, finals, teams);
    const b = m && box(etDay(m.game[1]))?.[m.game[0]];
    if (!b) {
      if (days > 5) p.result = "void";
      continue;
    }
    p.id = m.game[0];
    const side = Object.keys(b).find((t) => teams[t]?.[0] === p.team);
    const row = playerLine(p.player, b[side]);
    // no line or no minutes: he didn't play, so sportsbooks void it
    if (!row?.[1]) p.result = "void";
    else {
      p.actual = row[AT[p.market]] ?? 0;
      p.result = p.actual < p.first.line ? "win" : p.actual > p.first.line ? "loss" : "push";
    }
  }
  const list = [...posted.values()].sort(
    (a, b) => a.date.localeCompare(b.date) || a.player.localeCompare(b.player),
  );
  const live = [0, 0, 0, 0];
  for (const p of list) {
    if (p.result === "win") ((live[0] += 1), (live[3] += pays(p.first.under)));
    else if (p.result === "loss") ((live[1] += 1), (live[3] -= 1));
    else if (p.result === "push") live[2] += 1;
  }
  live[3] = round(live[3], 2);
  return {
    season,
    updated: now.toISOString(),
    rule: { edge: MIN_EDGE, worstPrice: WORST_PRICE },
    live,
    posted: list,
  };
}

async function main() {
  const i = process.argv.indexOf("--site");
  const site = i >= 0 ? process.argv[i + 1] : "props-site";
  const root = join(site, "cbb");
  const season = seasonLabel();
  const dir = join(site, "extra-lines/sgo-props/cbb");
  const files = (await readdir(dir).catch(() => [])).filter((f) => f.endsWith(".json"));
  const snaps = await Promise.all(files.map((f) => readJson(join(dir, f), { at: "", games: [] })));
  const sched = await readJson(join(root, `season-${season}.json`), { teams: {}, games: [] });
  const boxes = new Map();
  for (const f of await readdir(join(root, "box")).catch(() => []))
    boxes.set(f.slice(0, 10), await readJson(join(root, "box", f), {}));
  const file = join(root, `model-unders-${season}.json`);
  const out = build({
    season,
    prev: await readJson(file, null),
    pulls: lastPulls(snaps),
    projections: await readJson(join(root, "projections.json"), null),
    teams: sched.teams,
    finals: sched.games.filter((g) => g[3] != null && g[5] != null && g[3] + g[5] > 0),
    box: (day) => boxes.get(day),
  });
  await writeFile(file, JSON.stringify(out));
  console.log(
    `cbb model unders: ${out.posted.filter((p) => !p.result).length} open, record ${out.live[0]}-${out.live[1]} (${out.live[3]}u)`,
  );
}

if (process.argv[1]?.endsWith("model-unders.mjs"))
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
