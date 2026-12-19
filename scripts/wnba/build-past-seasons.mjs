/**
 * Past WNBA seasons for the team pages' season picker, from props-history/wnba-lines (built by
 * scripts/nba/export-lines.mjs … wnba from ESPN's odds feed): one file per season in
 * src/data/wnba/seasons/<year>.json.
 *
 *   node scripts/wnba/build-past-seasons.mjs <dir with wnba-lines-<year>.json> 2021 2025
 *
 * Row: [espnId, iso, away, home, awayScore, homeScore, homeSpread (close, else open), total, type, note, neutral]
 */
import { readFileSync, writeFileSync } from "node:fs";

const [dir = "wnba-lines", first = "2021", last = "2025"] = process.argv.slice(2);
for (let y = Number(first); y <= Number(last); y++) {
  const games = JSON.parse(readFileSync(`${dir}/wnba-lines-${y}.json`, "utf8"));
  // clubs only: All-Star sides (USA, WNBA Stars, Team Stewart…) play a game or two
  const count = new Map();
  for (const g of games) for (const t of [g.home, g.away]) count.set(t, (count.get(t) ?? 0) + 1);
  const club = (t) => (count.get(t) ?? 0) >= 20;
  const rows = games
    .filter((g) => Number.isFinite(g.hs) && Number.isFinite(g.as) && club(g.home) && club(g.away))
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((g) => [
      g.id,
      g.date.length === 17 ? g.date.replace("Z", ":00Z") : g.date,
      g.away,
      g.home,
      g.as,
      g.hs,
      g.close?.[0] ?? g.open?.[0] ?? null,
      g.close?.[1] ?? g.open?.[1] ?? null,
      g.type,
      g.note ?? null,
      g.neutral ? 1 : 0,
      // closing moneylines (home, away), for the team pages' units
      g.close?.[2] ?? null,
      g.close?.[3] ?? null,
    ]);
  // the Commissioner's Cup final doesn't count in the standings: mark it like a playoff game (type 3).
  // ESPN labels it "…Championship" from 2022; 2021's is the lone Cup game weeks after the rest.
  const cup = rows.filter((r) => /commissioner's cup/i.test(r[9] ?? ""));
  const final =
    cup.find((r) => /championship/i.test(r[9])) ??
    (cup.length > 1 && Date.parse(cup.at(-1)[1]) - Date.parse(cup.at(-2)[1]) > 14 * 86_400_000
      ? cup.at(-1)
      : null);
  if (final) {
    final[8] = 3;
    final[9] = "WNBA Commissioner's Cup Championship";
  }
  writeFileSync(`src/data/wnba/seasons/${y}.json`, JSON.stringify(rows));
  console.log(y, rows.length, "games ·", rows.filter((r) => r[6] != null).length, "with a spread");
}
