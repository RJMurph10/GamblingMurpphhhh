/**
 * Saves the day's top ten bets before their games start (.github/workflows/top-bets.yml). The site works every
 * league's picks out in the browser, so this opens the Top Bets page, reads the bets it found and updates the
 * year's file. A bet can join or leave a day only until its game starts (saveTop in src/lib/shared/top-bets.ts).
 *
 *   npx tsx scripts/top/save-top.ts <site url> <out-dir>     (out-dir = picks/top on props-site)
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { saveTop, type TopBet, type TopFile } from "../../src/lib/shared/top-bets";
import { easternDayOf } from "../../src/lib/shared/home-dates";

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
