/**
 * Writes public/data/past-bets/<year>.json from build_bets.py's /tmp/raw_bets.json, plus the finished 2026 MLB
 * and WNBA seasons from a dump of the site's own graded bets (HomeModel.bets, second argument).
 *   npx tsx research/calendar/write_bets.ts /tmp/raw_bets.json /tmp/top.json
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import type { PastBets, PastRow } from "../../src/lib/shared/past-bets";
import type { TopBet } from "../../src/lib/shared/top-bets";
import { easternDayOf } from "../../src/lib/shared/home-dates";

const [rawPath, livePath] = process.argv.slice(2);
type Raw = [string, string, number, number, ...unknown[]];
const raw = JSON.parse(readFileSync(rawPath, "utf8")) as {
  rows: Raw[];
  teams: Record<string, Record<string, string>>;
};
const iso = (t: string) => new Date(t).toISOString().replace(":00.000Z", "Z");
let moved = 0;
const byYear = new Map<string, PastRow[]>();
for (const [
  league,
  day,
  v,
  units,
  when,
  id,
  away,
  home,
  rule,
  market,
  side,
  line,
  price,
  player,
  team,
  stars,
] of raw.rows) {
  // a time that lands on another Eastern day than the calendar's would move the bet
  let t = iso(String(when));
  if (easternDayOf(t) !== day) {
    moved += 1;
    t = `${day}T23:00Z`;
  }
  const row = [
    league,
    t,
    id,
    away,
    home,
    rule,
    market,
    side,
    line,
    price,
    player,
    team,
    v,
    units,
    stars,
  ] as unknown as PastRow;
  const y = day.slice(0, 4);
  if (!byYear.has(y)) byYear.set(y, []);
  byYear.get(y)!.push(row);
}
// the site's own finished seasons
const live = (JSON.parse(readFileSync(livePath, "utf8")) as { league: string; bets?: TopBet[] }[])
  .filter((m) => m.league === "mlb" || m.league === "wnba")
  .flatMap((m) => m.bets ?? []);
for (const b of live) {
  if (!b.result || b.result === "void") continue;
  const y = easternDayOf(b.when).slice(0, 4);
  const [market, side] = b.player
    ? b.side.split("|")
    : [b.same.includes("|total") ? "total" : "spread", b.side];
  const line = Number(/[-−+]?\d+(\.\d+)?/.exec(b.text)?.[0].replace("−", "-") ?? 0);
  const res = b.result === "win" ? 1 : b.result === "loss" ? -1 : 0;
  byYear
    .get(y)!
    .push([
      b.league,
      iso(b.when),
      b.gameId,
      b.away,
      b.home,
      b.rule ?? `=${b.ruleName}`,
      market,
      side as PastRow[7],
      line,
      b.price,
      b.player ?? null,
      b.player ? (b.team ?? null) : null,
      res,
      Math.round(b.units * 1e4) / 1e4,
      0,
    ]);
}
const espn = (id: string) => `https://a.espncdn.com/i/teamlogos/ncaa/500-dark/${id}.png`;
const logoOf: Record<string, (id: string) => string> = {
  cfb: espn,
  cbb: espn,
  wcbb: espn,
  clax: (seo) => `https://www.ncaa.com/sites/default/files/images/logos/schools/bgd/${seo}.svg`,
};
mkdirSync("public/data/past-bets", { recursive: true });
for (const [y, bets] of byYear) {
  const used = new Set(bets.flatMap((b) => [`${b[0]}|${b[3]}`, `${b[0]}|${b[4]}`]));
  const logos: PastBets["logos"] = {};
  for (const [league, teams] of Object.entries(raw.teams)) {
    const mine = Object.entries(teams).filter(([name]) => used.has(`${league}|${name}`));
    if (mine.length)
      logos[league as "cfb"] = Object.fromEntries(mine.map(([n, id]) => [n, logoOf[league](id)]));
  }
  const pll = [...used].filter((k) => k.startsWith("pll|")).map((k) => k.slice(4));
  if (pll.length)
    logos.pll = Object.fromEntries(
      pll.map((n) => [n, `/logos/pll-${n.toLowerCase()}-${n === "Chrome" ? "app" : "2024"}.png`]),
    );
  bets.sort((a, b) => a[1].localeCompare(b[1]));
  const text = `{"logos":${JSON.stringify(logos)},"bets":[\n${bets.map((b) => JSON.stringify(b)).join(",\n")}\n]}\n`;
  writeFileSync(`public/data/past-bets/${y}.json`, text);
  console.log(y, bets.length, "bets", Math.round(text.length / 1024), "KB");
}
console.log("kept on the calendar's day:", moved);
