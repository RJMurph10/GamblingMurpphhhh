/**
 * Saves the day's top ten bets before their games start (.github/workflows/top-bets.yml). The site works every
 * league's picks out in the browser, so this opens the Top Bets page, reads the bets it found and updates the
 * year's file. A bet can join or leave a day only until its game starts (saveTop in src/lib/shared/top-bets.ts).
 * The Bet of the day locks in the morning; the rest of the top three stays live until each game starts.
 *
 *   npx tsx scripts/top/save-top.ts <site url> <out-dir>     (out-dir = picks/top on props-site)
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  PODIUM,
  saveTop,
  type Quote,
  type TopBet,
  type TopFile,
} from "../../src/lib/shared/top-bets";
import { easternDayOf } from "../../src/lib/shared/home-dates";
import { bestLineFor, type ShopFile } from "../../src/lib/shared/best-lines";
import { lineOf, propOf, whereProp } from "../../src/lib/shared/where-to-bet";
import type { UpcomingPropGame } from "../../src/lib/shared/prop-history.server";
import type { BookedAt } from "../../src/lib/shared/books";

async function readPage(url: string): Promise<TopBet[]> {
  const { chromium } = await import("playwright");
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 400, height: 900 } });
    await page.goto(`${url}/top`, { waitUntil: "domcontentloaded", timeout: 60_000 });
    // every league's season is graded on the page first
    const data = page.locator("#top-bets-data");
    await data.waitFor({ state: "attached", timeout: 240_000 });
    // forecasts and late files come in after the first pass
    await page.waitForTimeout(15_000);
    return JSON.parse((await data.textContent()) ?? "[]") as TopBet[];
  } finally {
    await browser.close();
  }
}

/** Null only when the file isn't there: a damaged one must stop the job, not start over. */
async function load(file: string): Promise<TopFile | null> {
  try {
    return JSON.parse(await readFile(file, "utf8")) as TopFile;
  } catch (e) {
    if ((e as { code?: string }).code === "ENOENT") return null;
    throw e;
  }
}

/** The day the morning load last finished (.github/workflows/morning-load.yml). */
async function loadedDay(): Promise<string | null> {
  try {
    const res = await fetch(
      `https://raw.githubusercontent.com/RJMurph10/GamblingMurpphhhh/props-site/morning/loaded.json?t=${Date.now()}`,
    );
    return res.ok ? ((await res.json()) as { day: string }).day : null;
  } catch {
    return null;
  }
}

const FRESH = 6 * 3_600_000;
const boards = new Map<string, Promise<unknown>>();
/** A file saved beside the list on props-site, read once. */
const beside = <T>(dir: string, file: string) => {
  if (!boards.has(file))
    boards.set(
      file,
      readFile(join(dir, "..", "..", file), "utf8").then(JSON.parse, () => null),
    );
  return boards.get(file) as Promise<T | null>;
};
/** The best price at the bet's own number now, with every book that has it; null when no fresh save says. */
async function bestAt(dir: string, b: TopBet, now: number): Promise<BookedAt | null> {
  const prop = propOf(b);
  if (prop) {
    const w = whereProp(
      await beside<UpcomingPropGame[]>(dir, `${b.league}/upcoming.json`),
      prop,
      b.when,
    );
    return w && w !== "none" && w.line === prop.line ? { books: w.books, price: w.price } : null;
  }
  if (!b.shop) return null;
  const w = bestLineFor(await beside<ShopFile>(dir, `best-lines/${b.league}.json`), b.shop, b.when);
  const same = w && (b.shop.market === "moneyline" || w.line === lineOf(b.text));
  return same && w.at && now - Date.parse(w.at) < FRESH ? { books: w.tied, price: w.price } : null;
}

/** The best number and price at any book right now, even if the number has moved off the bet's own. */
async function quoteNow(dir: string, b: TopBet, now: number): Promise<Quote | null> {
  const at = new Date(now).toISOString();
  const prop = propOf(b);
  if (prop) {
    const w = whereProp(
      await beside<UpcomingPropGame[]>(dir, `${b.league}/upcoming.json`),
      prop,
      b.when,
    );
    return w && w !== "none" ? { at, line: w.line, price: w.price, books: w.books } : null;
  }
  if (!b.shop) return null;
  const w = bestLineFor(await beside<ShopFile>(dir, `best-lines/${b.league}.json`), b.shop, b.when);
  if (!w?.at || now - Date.parse(w.at) >= FRESH) return null;
  const line = b.shop.market === "moneyline" ? null : w.line;
  return { at, line, price: w.price, books: w.tied };
}

async function main() {
  const [url, dir] = process.argv.slice(2);
  if (!url || !dir) throw new Error("usage: save-top.ts <site url> <out-dir>");
  const bets = await readPage(url.replace(/\/$/, ""));
  if (!bets.length) return console.log("no bets on the page, nothing saved");
  const now = Date.now();
  const loaded = await loadedDay();
  await mkdir(dir, { recursive: true });
  const years = new Set(bets.map((b) => easternDayOf(b.when).slice(0, 4)));
  for (const year of years) {
    const path = join(dir, `${year}.json`);
    const mine = bets.filter((b) => easternDayOf(b.when).startsWith(year));
    const old = await load(path);
    const next = saveTop(old, mine, now, loaded);
    if (!Object.keys(next.days).length) continue;
    // the last one before the start stays: the page has no live prices to show once a game is on
    for (const [day, d] of Object.entries(next.days)) {
      const before = old?.days[day];
      const bets = await Promise.all(
        d.bets.map(async (b, i) => {
          const was = before?.bets.find((x) => x.key === b.key);
          // for the top three's scorecard: the first look and the latest one before the start
          const seen = b.seen ?? was?.seen;
          const close = b.close ?? was?.close;
          const kept = { ...b, ...(seen ? { seen } : {}), ...(close ? { close } : {}) };
          if (b.result || Date.parse(b.when) <= now) return kept;
          const at = await bestAt(dir, b, now);
          const q = i < PODIUM || seen ? await quoteNow(dir, b, now) : null;
          // the same quote keeps its time, so a quiet run saves nothing
          const last =
            q && close && JSON.stringify({ ...q, at: close.at }) === JSON.stringify(close)
              ? close
              : q;
          return {
            ...kept,
            ...(at ? { at } : {}),
            ...(q && !seen ? { seen: q } : {}),
            ...(last ? { close: last } : {}),
          };
        }),
      );
      const same =
        before && JSON.stringify(before) === JSON.stringify({ ...d, bets, at: before.at });
      next.days[day] = same ? before : { ...d, bets };
    }
    if (JSON.stringify(old?.days) === JSON.stringify(next.days)) continue;
    await writeFile(path, `${JSON.stringify(next, null, 1)}\n`);
    for (const [day, d] of Object.entries(next.days).slice(-3))
      console.log(`${day}: ${d.bets.length} bets, ${d.bets.filter((b) => b.result).length} graded`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
