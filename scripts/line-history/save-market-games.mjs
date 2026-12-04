#!/usr/bin/env node
/**
 * "All lines" (every league's Markets tab): one file per game with every book's full-game spread / moneyline /
 * total and (NFL) every
 * half, quarter, team-total and special market (scripts/line-history/sgo-markets.mjs), kept after kickoff
 * so live and finished games still show them. Each pull before kickoff replaces the lines (the last one
 * is the close); the first pull's lines stay as the opener.
 *   <dir>/games/<ET day>-<away>-at-<home>.json
 *     { home, away, commence, at, full, books, mk, open: { at, books, mk } }
 *   <dir>/index.json  [{ f, home, away, commence }]  (newest season's games)
 *
 * A game with full-game lines only (the Odds API pull, when the SportsGameOdds one has no events left) is
 * saved too: it keeps the halves / quarters an earlier pull saved, and its middle line comes from the books.
 *
 * Every other league saves full-game lines only (markets/<league>), from the SportsGameOdds and Odds API
 * snapshots in extra-lines/. "Before the start" is judged by each snapshot's own time, so archived snapshots
 * can be replayed in time order to rebuild finished games (the last one before the start is the close).
 *
 *   node save-market-games.mjs <dir> <more-markets snapshot | -> <best-lines snapshot> [more snapshots…]
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const [dir, morePath, ...bestPaths] = process.argv.slice(2);
const read = async (p) => {
  try {
    return JSON.parse(await readFile(p, "utf8"));
  } catch {
    return null;
  }
};
const slug = (s) =>
  String(s ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
/** The game's day in US Eastern time (UTC−5), so a late kickoff stays on its own day. */
const etDay = (iso) => new Date(Date.parse(iso) - 5 * 3_600_000).toISOString().slice(0, 10);
export const gameFile = (g) => `${etDay(g.commence)}-${slug(g.away)}-at-${slug(g.home)}.json`;

const median = (xs) => {
  const v = xs.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
};
/** [home spread, total]: the middle of the books' main lines. */
export const middleLines = (books) => [
  median(books.map((b) => b.spread?.[0])),
  median(books.map((b) => b.total?.[0])),
];
const sameGame = (x, g) =>
  x.home === g.home &&
  x.away === g.away &&
  Math.abs(Date.parse(x.commence) - Date.parse(g.commence)) < 6 * 3_600_000;

/** A book with no line at all (SportsGameOdds lists some), or the consensus row: not a book to shop. */
const realBooks = (books) =>
  (books ?? []).filter((b) => b.key !== "consensus" && (b.spread || b.total || b.ml));

/** Save one pull's games (lines from before each game's start, by the pull's own time). */
async function saveSnapshot(moreFile, bestFile, byFile) {
  const more = moreFile?.games ?? [];
  const best = (bestFile?.games ?? []).map((g) => ({ ...g, books: realBooks(g.books) }));
  const at = moreFile?.at ?? bestFile?.at ?? new Date().toISOString();
  // games with only full-game lines in this pull
  const fullOnly = best.filter((b) => b.books?.length && !more.some((g) => sameGame(b, g)));
  const asOf = Math.min(Date.parse(at) || Date.now(), Date.now());
  let n = 0;
  for (const g of [...more, ...fullOnly.map((b) => ({ ...b, fullOnly: true }))]) {
    // only lines from before the start (in-game prices aren't the close)
    if (!(Date.parse(g.commence) > asOf)) continue;
    const f = gameFile(g);
    const path = join(dir, "games", f);
    const old = await read(path);
    const b = best.find((x) => sameGame(x, g));
    const books = b?.books ?? old?.books ?? [];
    // a full-game-only pull keeps the halves / quarters an earlier pull saved
    const mk = g.fullOnly ? (old?.mk ?? []) : (g.mk ?? []);
    const full = g.fullOnly ? middleLines(books) : (g.full ?? null);
    const rec = {
      home: g.home,
      away: g.away,
      commence: g.commence,
      at: g.at ?? at,
      full,
      books,
      mk,
      open: old?.open ?? { at: g.at ?? at, books, mk },
    };
    await writeFile(path, JSON.stringify(rec));
    byFile.set(f, { f, home: g.home, away: g.away, commence: g.commence });
    n += 1;
  }
  return n;
}

async function main() {
  await mkdir(join(dir, "games"), { recursive: true });
  const index = (await read(join(dir, "index.json"))) ?? [];
  const byFile = new Map(index.map((r) => [r.f, r]));
  const moreFile = morePath && morePath !== "-" ? await read(morePath) : null;
  // oldest pull first, so the last one before each start is the close
  const snaps = (await Promise.all(bestPaths.map(read)))
    .filter(Boolean)
    .sort((a, b) => String(a.at).localeCompare(String(b.at)));
  let n = 0;
  if (moreFile || snaps.length <= 1) n += await saveSnapshot(moreFile, snaps[0] ?? null, byFile);
  else for (const s of snaps) n += await saveSnapshot(null, s, byFile);
  // keep about a season and a half of games in the index
  const cutoff = Date.now() - 500 * 86_400_000;
  const out = [...byFile.values()]
    .filter((r) => Date.parse(r.commence) > cutoff)
    .sort((a, b) => a.commence.localeCompare(b.commence));
  await writeFile(join(dir, "index.json"), JSON.stringify(out));
  console.log(`all lines: ${n} games saved, ${out.length} in the index`);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
