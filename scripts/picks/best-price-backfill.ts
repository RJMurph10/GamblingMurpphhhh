/**
 * One time: what the best big book and DraftKings had for the picks logged before best-price.ts existed, from
 * the saved line pulls (props-site extra-lines/<source>/<league>/<hour>.json). Uses the first pull within 6 hours after the
 * pick was logged and before the game, or the last one in the 3 hours before it. Marked `later: true`. No odds requests.
 *
 *   npx tsx scripts/picks/best-price-backfill.ts <props-site dir>
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { findGame, type ShopFile } from "../../src/lib/shared/best-lines";
import { shopFor, type LoggedPick } from "./best-price";

const site = process.argv[2];
const HOUR = 3_600_000;
type Names = { home: string; away: string };
const json = (f: string) => JSON.parse(readFileSync(f, "utf8"));

for (const league of ["nba", "cbb", "nfl", "cfb", "nhl"]) {
  const pulls: { at: number; file: ShopFile }[] = [];
  for (const src of ["rundown", "sgo", "oddsapi"]) {
    const dir = join(site, "extra-lines", src, league);
    if (!existsSync(dir)) continue;
    for (const f of readdirSync(dir)) {
      const s = json(join(dir, f));
      if (s.at && s.games?.length)
        pulls.push({ at: Date.parse(s.at), file: { at: s.at, league, games: s.games } });
    }
  }
  pulls.sort((a, b) => a.at - b.at);
  // ESPN id → full names, passed in (this can run where ESPN can't be reached)
  const names: Record<string, Names> = json(join(site, "names.json"))[league] ?? {};
  const dir = join(site, "picks", league);
  let noted = 0;
  let old = 0;
  for (const f of readdirSync(dir).filter((x) => /^\d{4}-\d\d-\d\d\.json$/.test(x))) {
    const data = json(join(dir, f)) as {
      picks: (LoggedPick & { firstSeen: string; score?: unknown })[];
    };
    let changed = false;
    for (const p of data.picks) {
      const n = names[p.id.match(/^\d+/)?.[0] ?? ""];
      if (p.shop || !p.score || !n) continue;
      old++;
      const seen = Date.parse(p.firstSeen);
      const tip = Date.parse(p.tip);
      const has = (x: { file: ShopFile }) =>
        !!findGame(x.file.games, { ...n, market: "total", side: "over" }, p.tip);
      const near = [
        ...pulls.filter((x) => x.at >= seen && x.at < Math.min(tip, seen + 6 * HOUR)),
        ...pulls.filter((x) => x.at < seen && x.at >= seen - 3 * HOUR).reverse(),
      ].filter(has);
      for (const x of near) {
        const shop = shopFor(p, n, x.file, x.at);
        if (!shop || shop.dkLine === null) continue;
        p.shop = { ...shop, later: true };
        changed = true;
        noted++;
        break;
      }
    }
    if (changed) writeFileSync(join(dir, f), JSON.stringify(data, null, 1));
  }
  console.log(`${league}: ${noted} of ${old} graded picks (${pulls.length} pulls)`);
}
