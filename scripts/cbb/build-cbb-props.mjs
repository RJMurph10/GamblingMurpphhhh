#!/usr/bin/env node
/**
 * Men's college basketball player-prop boards for the game page's Props tab, from the SportsGameOdds
 * snapshots the morning lines pull already saves (props-site extra-lines/sgo-props/cbb/<hour>.json,
 * rows [player, home|away, statID, line, over, under, book]). No requests: it only reads those files.
 *
 *   node scripts/cbb/build-cbb-props.mjs --snaps <dir of snapshots> --out <props-site>/cbb/props
 *
 * Writes <out>/<US Eastern day>.json: [{ id, home, away, commence, at, props, bk?, bp? }]
 *   props  [[player, "home" | "away", market, line, over, under, opened]]: each player's market at
 *          DraftKings when posted, else FanDuel, BetMGM, Caesars; the newest pull before tip-off, and
 *          the line in the first pull that had it ("opened")
 *   bk     "player|market" → the book's tag where the line isn't DraftKings' (FD, MGM, CZR)
 *   bp     "player|market" → [best over, its book, best under, its book] across the books at that line
 */
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const args = process.argv.slice(2);
const opt = (n, d) => {
  const i = args.indexOf(`--${n}`);
  return i >= 0 ? args[i + 1] : d;
};

/** SportsGameOdds stat ids → the site's market labels (the NBA's). */
export const LABELS = {
  points: "Points",
  rebounds: "Rebounds",
  assists: "Assists",
  threePointersMade: "3-pointers",
  "points+rebounds+assists": "Pts+Reb+Ast",
  "points+rebounds": "Pts+Reb",
  "points+assists": "Pts+Ast",
  "rebounds+assists": "Reb+Ast",
  steals: "Steals",
  blocks: "Blocks",
  turnovers: "Turnovers",
};
const ORDER = ["draftkings", "fanduel", "betmgm", "caesars"];
const TAGS = {
  fanduel: "FD",
  betmgm: "MGM",
  caesars: "CZR",
  espnbet: "theScore",
  fanatics: "FAN",
  hardrockbet: "HR",
  bet365: "365",
};
const NAMES = {
  draftkings: "DraftKings",
  fanduel: "FanDuel",
  betmgm: "BetMGM",
  caesars: "Caesars",
  espnbet: "theScore Bet",
  fanatics: "Fanatics",
  hardrockbet: "Hard Rock",
  bet365: "bet365",
};

const imp = (o) => (o < 0 ? -o / (-o + 100) : 100 / (o + 100));
const payout = (o) => (o > 0 ? o / 100 : 100 / -o);
const rank = (b) => (ORDER.includes(b) ? ORDER.indexOf(b) : ORDER.length);
/** The game's day in US Eastern time (UTC−5), so a late tip stays on its own day. */
export const etDay = (iso) => new Date(Date.parse(iso) - 5 * 3_600_000).toISOString().slice(0, 10);

/** One book's main line among its rows: both sides priced and closest to even, else the over nearest even. */
function mainOf(rows) {
  const score = (r) =>
    (r[4] != null && r[5] != null ? 0 : 1) +
    (r[4] != null && r[5] != null
      ? Math.abs(imp(r[4]) - imp(r[5]))
      : Math.abs(imp(r[4] ?? r[5]) - 0.5));
  return [...rows].sort((a, b) => score(a) - score(b))[0];
}

/** A game's board from its pulls (oldest first), all taken before tip-off. */
export function boardOf(pulls) {
  const latest = pulls.at(-1);
  const groups = new Map();
  for (const r of latest.game.props) {
    const label = LABELS[r[2]];
    if (!label || r[3] == null || (r[4] == null && r[5] == null)) continue;
    const k = `${r[0]}|${label}`;
    (groups.get(k) ?? groups.set(k, []).get(k)).push(r);
  }
  // where each player's market opened: the first pull that had it (the same book when it had one)
  const opened = (player, label, book) => {
    for (const p of pulls) {
      const rows = p.game.props.filter((r) => r[0] === player && LABELS[r[2]] === label);
      if (!rows.length) continue;
      const same = rows.filter((r) => r[6] === book);
      return mainOf(same.length ? same : rows)[3];
    }
    return null;
  };
  const props = [];
  const bk = {};
  const bp = {};
  for (const [k, rows] of groups) {
    const book = [...new Set(rows.map((r) => r[6]))].sort((a, b) => rank(a) - rank(b))[0];
    const main = mainOf(rows.filter((r) => r[6] === book));
    const [player, side, , line, over, under] = main;
    const label = LABELS[main[2]];
    props.push([player, side, label, line, over, under, opened(player, label, book)]);
    if (book !== "draftkings") bk[k] = TAGS[book] ?? book;
    // best price per side at this line across the books
    const best = [null, null, null, null];
    for (const r of rows) {
      if (r[3] !== line) continue;
      if (r[4] != null && (best[0] == null || payout(r[4]) > payout(best[0])))
        [best[0], best[1]] = [r[4], NAMES[r[6]] ?? r[6]];
      if (r[5] != null && (best[2] == null || payout(r[5]) > payout(best[2])))
        [best[2], best[3]] = [r[5], NAMES[r[6]] ?? r[6]];
    }
    if (best[0] != null || best[2] != null) bp[k] = best;
  }
  props.sort(
    (x, y) => x[1].localeCompare(y[1]) || x[0].localeCompare(y[0]) || x[2].localeCompare(y[2]),
  );
  const g = latest.game;
  return {
    id: g.id,
    home: g.home,
    away: g.away,
    commence: g.commence,
    at: latest.at,
    props,
    ...(Object.keys(bk).length ? { bk } : {}),
    ...(Object.keys(bp).length ? { bp } : {}),
  };
}

async function main() {
  const dir = opt("snaps", "props-site/extra-lines/sgo-props/cbb");
  const out = opt("out", "props-site/cbb/props");
  const files = (await readdir(dir).catch(() => [])).filter((f) => f.endsWith(".json")).sort();
  const byGame = new Map();
  for (const f of files) {
    const snap = JSON.parse(await readFile(join(dir, f), "utf8"));
    const at = snap.at ?? f;
    for (const game of snap.games ?? []) {
      // in-game prices aren't the pregame line
      if (!(Date.parse(at) < Date.parse(game.commence))) continue;
      (byGame.get(game.id) ?? byGame.set(game.id, []).get(game.id)).push({ at, game });
    }
  }
  const byDay = new Map();
  for (const pulls of byGame.values()) {
    pulls.sort((a, b) => String(a.at).localeCompare(String(b.at)));
    const board = boardOf(pulls);
    if (!board.props.length) continue;
    const day = etDay(board.commence);
    (byDay.get(day) ?? byDay.set(day, []).get(day)).push(board);
  }
  await mkdir(out, { recursive: true });
  for (const [day, games] of byDay) {
    games.sort((a, b) => a.commence.localeCompare(b.commence));
    await writeFile(join(out, `${day}.json`), JSON.stringify(games));
  }
  const n = [...byDay.values()].reduce((s, g) => s + g.length, 0);
  console.log(`cbb props: ${files.length} pulls → ${n} games on ${byDay.size} days`);
}

if (process.argv[1]?.endsWith("build-cbb-props.mjs"))
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
