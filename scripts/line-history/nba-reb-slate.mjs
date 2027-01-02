#!/usr/bin/env node
/**
 * Today's ★ NBA rebound unders, posted as soon as the lines open. Runs every hour right after the upcoming
 * boards are built, from saved files only (no requests):
 *   in   nba/upcoming.json (lines posted so far), nba/reb-stars-<season>.json (projection inputs),
 *        extra-lines/sgo-props/nba (the morning pull's rebound props at each big book)
 *   out  nba/reb-slate.json { updated, picks: [{ id, date, game, player, playerId, team, proj,
 *        first: { at, line, under }, line, under, live, best }] }
 *        nba/prop-best.json { at, best }: the best book for each of the model's upcoming picks
 * "first" is kept from the run a pick first qualified: books move toward this side (19% of picks fell and 2%
 * rose by the close in 2026-27, and the same picks did 6 points worse at the closing number). A pick that
 * no longer qualifies stays on the list with live: false until its game starts.
 *
 *   node scripts/line-history/nba-reb-slate.mjs --site props-site
 */
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { isRebStar, REB_STAR_WORST_PRICE, rebProjection } from "./nba-reb-stars.mjs";

const args = process.argv.slice(2);
const opt = (n, d) => {
  const i = args.indexOf(`--${n}`);
  return i >= 0 ? args[i + 1] : d;
};
const BOOK = {
  draftkings: "DraftKings",
  fanduel: "FanDuel",
  betmgm: "BetMGM",
  caesars: "Caesars",
  espnbet: "theScore Bet",
  fanatics: "Fanatics",
  hardrockbet: "Hard Rock",
  bet365: "bet365",
};
const norm = (s) =>
  String(s ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[.'’-]/g, "")
    .replace(/\b(jr|sr|ii|iii|iv|v)\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
const payout = (o) => (o > 0 ? o / 100 : 100 / -o);

/** [line, price, book] for the best under: the highest line, then the best price, none worse than -160. */
export function bestUnder(player, date, props, market = "rebounds") {
  const t = Date.parse(date);
  let best = null;
  for (const g of props?.games ?? []) {
    if (Math.abs(Date.parse(g.commence) - t) > 6 * 3_600_000) continue;
    for (const [who, , stat, line, , under, book] of g.props ?? []) {
      if (stat !== market || under == null || under < REB_STAR_WORST_PRICE || !BOOK[book]) continue;
      if (norm(who) !== norm(player)) continue;
      if (!best || line > best[0] || (line === best[0] && payout(under) > payout(best[1])))
        best = [line, under, BOOK[book]];
    }
  }
  return best;
}

/** The best under for each of the model's upcoming rebound and block picks: "gameId|player|market" → [line, price, book]. */
export function modelBest(model, props, now = new Date()) {
  const best = {};
  // a pull from another day says nothing about today's price
  if (!props?.at || now.getTime() - Date.parse(props.at) > 20 * 3_600_000) return best;
  for (const p of model?.picks ?? []) {
    if (p.result || !(Date.parse(p.date) > now.getTime())) continue;
    const b = bestUnder(p.player, p.date, props, String(p.market).toLowerCase());
    if (b && b[0] >= p.line) best[`${p.id}|${p.player}|${p.market}`] = b;
  }
  return best;
}

/** The slate from the upcoming boards; prev = the last slate (its "first" prices are kept). */
export function slateOf({ upcoming, stars, prev, props, now = new Date() }) {
  const ids = new Map();
  for (const [a, [name, team]] of Object.entries(stars?.names ?? {})) {
    const k = norm(name);
    // two players with one name: only a match on the team counts
    ids.set(`${k}|${team}`, a);
    ids.set(k, ids.has(k) ? null : a);
  }
  const before = new Map((prev?.picks ?? []).map((p) => [`${p.id}|${p.playerId}`, p]));
  const picks = [];
  for (const g of upcoming ?? []) {
    if (!(Date.parse(g.date) > now.getTime())) continue;
    for (const [player, team, market, line, , under] of g.props) {
      if (market !== "Rebounds") continue;
      const playerId = ids.get(`${norm(player)}|${team}`) ?? ids.get(norm(player));
      const i = playerId && stars.inputs?.[playerId];
      if (!i) continue;
      const x = { rs: i[0], r10: i[1], minEw: i[2], games: i[3] };
      const live = isRebStar(x, line, under);
      const old = before.get(`${g.id}|${playerId}`);
      if (!live && !old) continue;
      const best = live ? bestUnder(player, g.date, props) : null;
      picks.push({
        id: g.id,
        date: g.date,
        game: g.name,
        player,
        playerId,
        team,
        proj: Math.round(rebProjection(x) * 10) / 10,
        first: old?.first ?? { at: now.toISOString(), line, under },
        line,
        under: under ?? null,
        live,
        // a morning price at a lower line than the one on the board now is out of date
        best: best && best[0] >= line ? best : null,
      });
    }
  }
  picks.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      Number(b.live) - Number(a.live) ||
      b.first.under - a.first.under,
  );
  return { updated: now.toISOString(), picks };
}

const readJson = (f, d) =>
  readFile(f, "utf8").then(
    (t) => JSON.parse(t),
    () => d,
  );

async function main() {
  const site = opt("site", "props-site");
  const dir = join(site, "nba");
  const files = (await readdir(dir)).filter((f) => /^reb-stars-\d{4}-\d{2}\.json$/.test(f)).sort();
  const stars = await readJson(join(dir, files.at(-1) ?? "none"), null);
  const pulls = join(site, "extra-lines", "sgo-props", "nba");
  const last = (await readdir(pulls).catch(() => []))
    .filter((f) => f.endsWith(".json"))
    .sort()
    .at(-1);
  const props = last ? await readJson(join(pulls, last), null) : null;
  await writeFile(
    join(dir, "prop-best.json"),
    JSON.stringify({
      at: props?.at ?? null,
      best: modelBest(await readJson(join(dir, "model-props.json"), null), props),
    }),
  );
  const out = slateOf({
    upcoming: await readJson(join(dir, "upcoming.json"), []),
    stars,
    prev: await readJson(join(dir, "reb-slate.json"), null),
    props,
  });
  await writeFile(join(dir, "reb-slate.json"), JSON.stringify(out));
  console.log(
    `nba ★ slate: ${out.picks.length} picks, ${out.picks.filter((p) => p.live).length} still live`,
  );
}

if (process.argv[1]?.endsWith("nba-reb-slate.mjs"))
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
