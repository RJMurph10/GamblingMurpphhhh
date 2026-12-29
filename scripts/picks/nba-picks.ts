/**
 * NBA picks at the opener: run a few times a day (GitHub Actions, scripts/picks workflow). Uses the
 * site's own model code on ESPN's live schedule, records each spread/total pick the first time it
 * appears (with the opening line and the time), and sends a phone alert for new ★ picks.
 *
 *   npx tsx scripts/picks/nba-picks.ts <out-dir>      (out-dir = the picks folder on props-site)
 *   NTFY_TOPIC=...   optional: push alerts through ntfy.sh (free app; subscribe to the same topic)
 *
 * <out-dir>/nba/<ET day>.json: { day, picks: [{ id, game, tip, market, pick, line, open, model,
 *   edge, best, firstSeen, latest, latestAt, alerted }] }. A pick keeps its first-seen line; later
 *   runs only update `latest` (the current line), so the file is a record of the price you could have
 *   bet when the pick went out, and of how the line moved after.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { etDayKey } from "../../src/lib/nba/nba";
import { runNbaModel } from "../../src/lib/nba/nba-model";
import {
  fetchNbaInjuries,
  fetchNbaPriorTeams,
  fetchNbaSchedule,
} from "../../src/lib/nba/nba.server";
import { starAdjust, type StarFile } from "../../src/lib/nba/star-absence";
import { TOTAL_BEST_MIN, type NbaModelRow } from "../../src/lib/nba/nba-model";
import { bestLineFor, type ShopFile } from "../../src/lib/shared/best-lines";
import { targetRows } from "../../src/lib/shared/target-numbers";

const OUT = process.argv[2] ?? "picks";
const TOPIC = process.env.NTFY_TOPIC ?? "";
const HOURS = 36;
/** The number that can be bet right now; the model picks off the opener, which is often gone. */
const nowOr = (now: number | null | undefined, open: number) => now ?? open;
/** Picks and evenings already sent by this run: a save that lost a race is worked out again, the alert isn't. */
const SENT = process.env.SENT_FILE ?? "";
async function sent(): Promise<string[]> {
  return SENT ? readFile(SENT, "utf8").then(JSON.parse, () => []) : [];
}
const remember = async (ids: string[]) => {
  if (SENT) await writeFile(SENT, JSON.stringify([...(await sent()), ...ids]));
};
const BOOKS_FRESH = 20 * 60_000;
const signed = (n: number) => (n === 0 ? "PK" : n > 0 ? `+${n}` : String(n));

interface Saved {
  id: string;
  game: string;
  tip: string;
  market: "spread" | "total";
  pick: string;
  line: number;
  open: number | null;
  model: number;
  edge: number;
  best: boolean;
  firstSeen: string;
  latest: number | null;
  latestAt: string;
  alerted: boolean;
}

async function main() {
  const [games, prior, injuries] = await Promise.all([
    fetchNbaSchedule(),
    fetchNbaPriorTeams(),
    fetchNbaInjuries().catch(() => []),
  ]);
  // this season's stars, built just before by nba-stars.mjs
  let stars: StarFile | null = null;
  try {
    if (process.env.STARS_FILE) stars = JSON.parse(await readFile(process.env.STARS_FILE, "utf8"));
  } catch {
    stars = null;
  }
  const now = Date.now();
  const rows = runNbaModel(games, prior, (g) =>
    starAdjust(g.home.team.abbr, g.away.team.abbr, stars, injuries),
  ).filter(
    (r) => r.game.status === "scheduled" && Date.parse(r.game.date) - now < HOURS * 3_600_000,
  );
  await mkdir(join(OUT, "nba"), { recursive: true });
  await sendTargets(rows, now).catch((e) => console.error("targets failed", e));
  // every big book's line, when the last pull is recent (saved by this job and rundown-lines.yml)
  let books: ShopFile | null = null;
  try {
    books = JSON.parse(await readFile(join(OUT, "..", "best-lines", "nba.json"), "utf8"));
  } catch {
    // DraftKings only
  }
  /** ★ totals: the best number at any big book, for the alert. */
  const where = new Map<string, string>();
  const stamp = new Date().toISOString();
  const byDay = new Map<string, Saved[]>();
  for (const r of rows) {
    const g = r.game;
    const name = `${g.away.team.abbr} @ ${g.home.team.abbr}`;
    const day = etDayKey(g.date);
    const list = byDay.get(day) ?? [];
    const total = r.total ? nowOr(g.odds?.total, r.total.line) : 0;
    const spread = r.spread ? nowOr(g.odds?.spread, r.spread.line) : 0;
    if (r.total?.best && books) {
      const names = { home: g.home.team.name, away: g.away.team.name };
      const b = bestLineFor(books, { ...names, market: "total", side: r.total.pick }, g.date);
      if (b?.at && now - Date.parse(b.at) < BOOKS_FRESH)
        where.set(
          `${g.id}-total`,
          `, best ${b.line}${b.price ? ` (${b.price > 0 ? "+" : ""}${b.price})` : ""} at ${b.book}`,
        );
    }
    if (r.total)
      list.push({
        id: `${g.id}-total`,
        game: name,
        tip: g.date,
        market: "total",
        pick: `${r.total.pick === "over" ? "Over" : "Under"} ${total}`,
        line: total,
        open: g.odds?.totalOpen ?? null,
        model: Math.round(r.pred.total * 10) / 10,
        edge: Math.round(r.total.edge * 10) / 10,
        best: r.total.best,
        firstSeen: stamp,
        latest: g.odds?.total ?? null,
        latestAt: stamp,
        alerted: false,
      });
    if (r.spread)
      list.push({
        id: `${g.id}-spread`,
        game: name,
        tip: g.date,
        market: "spread",
        pick: `${r.spread.pick === "home" ? g.home.team.abbr : g.away.team.abbr} ${signed(r.spread.pick === "home" ? spread : -spread)}`,
        line: spread,
        open: g.odds?.spreadOpen ?? null,
        model: Math.round(r.pred.margin * 10) / 10,
        edge: Math.round(r.spread.edge * 10) / 10,
        best: r.spread.best,
        firstSeen: stamp,
        latest: g.odds?.spread ?? null,
        latestAt: stamp,
        alerted: false,
      });
    byDay.set(day, list);
  }
  await mkdir(join(OUT, "nba"), { recursive: true });
  const fresh: Saved[] = [];
  for (const [day, found] of byDay) {
    const file = join(OUT, "nba", `${day}.json`);
    let saved: Saved[] = [];
    try {
      saved = JSON.parse(await readFile(file, "utf8")).picks ?? [];
    } catch {
      // first run of the day
    }
    const byId = new Map(saved.map((p) => [p.id, p]));
    for (const p of found) {
      const old = byId.get(p.id);
      if (old) {
        // keep the first-seen pick and line; track where the line is now
        old.latest = p.latest;
        old.latestAt = stamp;
      } else {
        byId.set(p.id, p);
        if (p.best && p.market === "total") fresh.push(p);
      }
    }
    const picks = [...byId.values()].sort(
      (a, b) => a.tip.localeCompare(b.tip) || a.id.localeCompare(b.id),
    );
    await writeFile(file, JSON.stringify({ day, updated: stamp, picks }, null, 1));
    console.log(`${day}: ${picks.length} picks (${found.length} now on the board)`);
  }
  const already = await sent();
  for (let i = fresh.length - 1; i >= 0; i--) if (already.includes(fresh[i].id)) fresh.splice(i, 1);
  if (!fresh.length) {
    console.log("no new ★ picks");
    return;
  }
  const lines = fresh.map(
    (p) =>
      `★ ${p.pick} · ${p.game} (opened ${p.open ?? "?"}, model ${p.model}${where.get(p.id) ?? ""})`,
  );
  console.log(lines.join("\n"));
  if (!TOPIC) {
    console.log("NTFY_TOPIC not set: no phone alert");
    return;
  }
  const res = await fetch(`https://ntfy.sh/${encodeURIComponent(TOPIC)}`, {
    method: "POST",
    headers: { Title: `NBA ★ totals: ${fresh.length} new`, Tags: "basketball", Priority: "high" },
    body: `${lines.join("\n")}\nThe edge is at the opener: skip it if the number has moved 3+ points.`,
  });
  console.log(`ntfy: ${res.status}`);
  if (res.ok) {
    await remember(fresh.map((p) => p.id));
    // mark them alerted
    for (const [day] of byDay) {
      const file = join(OUT, "nba", `${day}.json`);
      const data = JSON.parse(await readFile(file, "utf8"));
      for (const p of data.picks) if (fresh.some((f) => f.id === p.id)) p.alerted = true;
      await writeFile(file, JSON.stringify(data, null, 1));
    }
  }
}

/**
 * Once an evening (5 PM Central on), before tomorrow's lines go up: our total for each game and the numbers to bet at, saved to
 * <out-dir>/nba/targets.json and sent to the phone. The file's time shows the numbers came before the lines.
 */
async function sendTargets(rows: NbaModelRow[], now: number) {
  const hour = Number(
    new Date(now).toLocaleString("en-US", {
      timeZone: "America/Chicago",
      hour: "numeric",
      hourCycle: "h23",
    }),
  );
  if (hour < 17) return;
  const day = etDayKey(new Date(now + 86_400_000));
  const file = join(OUT, "nba", "targets.json");
  try {
    if (JSON.parse(await readFile(file, "utf8")).day === day) return;
  } catch {
    // first evening
  }
  const games = targetRows(rows, (r) => (r.early ? null : TOTAL_BEST_MIN), now, 48).filter(
    (t) => t.now === null && etDayKey(t.when) === day,
  );
  if (!games.length) return;
  await writeFile(file, JSON.stringify({ day, at: new Date(now).toISOString(), games }, null, 1));
  if (!TOPIC || (await sent()).includes(day)) return;
  await remember([day]);
  await fetch(`https://ntfy.sh/${encodeURIComponent(TOPIC)}`, {
    method: "POST",
    headers: { Title: "NBA totals to look for tomorrow", Tags: "basketball" },
    body: `${games
      .map((t) => `${t.away} @ ${t.home}: over ${t.over} or lower, under ${t.under} or higher`)
      .join("\n")}\nOnly if a book opens there or better.`,
  });
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
