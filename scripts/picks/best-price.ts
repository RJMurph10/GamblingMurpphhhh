/**
 * Notes the best price on each logged game pick, next to DraftKings' at the same moment, so the site can show
 * what shopping around is worth on live picks (grade-picks.mjs grades both). Runs after the pick loggers with
 * the lines already saved (props-site best-lines/<league>.json): no odds requests.
 *
 *   npx tsx scripts/picks/best-price.ts <props-site dir> <league...>
 *   each pick gets shop: { book, line, price, dkLine, dkPrice, books, at }, once, from a save under 3 hours old.
 *   Lines are from the pick's side (total: the total; moneyline: 0).
 */
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { bestLineFor, type ShopFile, type ShopRequest } from "../../src/lib/shared/best-lines";

const PATHS: Record<string, string> = {
  nba: "basketball/nba",
  cbb: "basketball/mens-college-basketball",
  nfl: "football/nfl",
  cfb: "football/college-football",
  nhl: "hockey/nhl",
};
const FRESH = 3 * 3_600_000;

export interface LoggedPick {
  id: string;
  game: string;
  tip: string;
  market: "total" | "spread" | "moneyline";
  pick: string;
  shop?: unknown;
}

/** The note for one pick, or null when no fresh save has it at two books. */
export function shopFor(
  p: LoggedPick,
  names: { home: string; away: string },
  file: ShopFile,
  now: number,
) {
  const home = p.pick.split(" ")[0] === p.game.split(" @ ")[1];
  const side: ShopRequest["side"] =
    p.market === "total" ? (p.pick.startsWith("Over") ? "over" : "under") : home ? "home" : "away";
  const b = bestLineFor(file, { ...names, market: p.market, side }, p.tip);
  if (!b || b.books < 2 || !b.at || now - Date.parse(b.at) > FRESH) return null;
  return {
    book: b.book,
    line: b.line,
    price: b.price,
    dkLine: b.draftkings,
    dkPrice: b.draftkingsPrice,
    books: b.books,
    at: b.at,
  };
}

async function namesOf(league: string, day: string) {
  const all =
    league === "cbb" ? "&groups=50&limit=400" : league === "cfb" ? "&groups=80&limit=200" : "";
  const out = new Map<string, { home: string; away: string }>();
  try {
    const r = await fetch(
      `https://site.api.espn.com/apis/site/v2/sports/${PATHS[league]}/scoreboard?dates=${day.replace(/-/g, "")}${all}`,
      { signal: AbortSignal.timeout(20_000) },
    );
    const j = (await r.json()) as {
      events?: {
        id: string;
        competitions?: {
          competitors?: { homeAway: string; team?: { displayName?: string } }[];
        }[];
      }[];
    };
    for (const e of j.events ?? []) {
      const t = (h: string) =>
        e.competitions?.[0]?.competitors?.find((x) => x.homeAway === h)?.team?.displayName ?? "";
      out.set(String(e.id), { home: t("home"), away: t("away") });
    }
  } catch {
    // the next run tries again
  }
  return out;
}

async function main() {
  const [site, ...leagues] = process.argv.slice(2);
  const now = Date.now();
  const today = new Date(now - 12 * 3_600_000).toISOString().slice(0, 10);
  for (const league of leagues.filter((l) => PATHS[l])) {
    let file: ShopFile;
    let days: string[];
    try {
      file = JSON.parse(await readFile(join(site, "best-lines", `${league}.json`), "utf8"));
      days = (await readdir(join(site, "picks", league))).filter(
        (f) => /^\d{4}-\d\d-\d\d\.json$/.test(f) && f.slice(0, 10) >= today,
      );
    } catch {
      continue;
    }
    let noted = 0;
    for (const f of days) {
      const path = join(site, "picks", league, f);
      const data = JSON.parse(await readFile(path, "utf8")) as { picks: LoggedPick[] };
      const todo = data.picks.filter((p) => !p.shop && Date.parse(p.tip) > now);
      if (!todo.length) continue;
      const names = await namesOf(league, f.slice(0, 10));
      let changed = false;
      for (const p of todo) {
        const n = names.get(p.id.match(/^\d+/)?.[0] ?? "");
        const shop = n && shopFor(p, n, file, now);
        if (!shop) continue;
        p.shop = shop;
        changed = true;
        noted++;
      }
      if (changed) await writeFile(path, JSON.stringify(data, null, 1));
    }
    console.log(`${league}: best price noted on ${noted} picks`);
  }
}

if (process.argv[1]?.endsWith("best-price.ts"))
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
