/**
 * Women's college basketball ★ picks before tip-off: the site's own model on the live schedule, each ★ total,
 * short-handed spread and short-handed moneyline logged the first time it appears, then graded by
 * grade-picks.mjs. Same file format as cbb-picks.ts, with the rule in `tag` ("total" = wcbb-total, ...).
 *
 *   npx tsx scripts/picks/wcbb-picks.ts <props-site dir>
 *   reads wcbb/out.json (who's missing), writes picks/wcbb/<ET day>.json
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { etDayKey } from "../../src/lib/wcbb/wcbb";
import { runWcbbModel, type WcbbModelRow } from "../../src/lib/wcbb/wcbb-model";
import { withOut, type WcbbOutFile } from "../../src/lib/wcbb/wcbb-out";

const HOURS = 36;

export interface WcbbSaved {
  id: string;
  game: string;
  tip: string;
  market: "total" | "spread" | "moneyline";
  pick: string;
  line: number;
  price?: number;
  openHome?: number | null;
  openAway?: number | null;
  open: number | null;
  model: number;
  edge: number | null;
  best: true;
  stars: 1 | 2 | 3;
  tag: string;
  note?: string;
  firstSeen: string;
  latest: number | null;
  latestAt: string;
}

const signed = (n: number) => (n > 0 ? `+${n}` : String(n));
const one = (n: number) => Math.round(n * 10) / 10;

/** The ★ bets on one upcoming game. */
export function picksOf(r: WcbbModelRow, stamp: string): WcbbSaved[] {
  const g = r.game;
  const base = {
    game: `${g.away.team.abbr} @ ${g.home.team.abbr}`,
    tip: g.date,
    best: true as const,
    firstSeen: stamp,
    latestAt: stamp,
  };
  const out: WcbbSaved[] = [];
  // the number that can be bet right now; the model picks off the opener
  const total = g.odds?.total ?? r.best?.line ?? 0;
  if (r.best)
    out.push({
      ...base,
      id: `${g.id}-total`,
      market: "total",
      pick: `${r.best.pick === "over" ? "Over" : "Under"} ${total}`,
      line: total,
      open: g.open?.total ?? null,
      model: one(r.pred.total),
      edge: one(r.best.edge),
      stars: r.best.stars,
      tag: r.best.rule === "edge" ? "total" : r.best.stars === 3 ? "tourney-strong" : "tourney",
      latest: g.odds?.total ?? null,
    });
  const note = r.short ? `opponent missing ${r.short.minutes} more minutes` : undefined;
  if (r.short)
    out.push({
      ...base,
      id: `${g.id}-short`,
      market: "spread",
      pick: `${g[r.short.pick].team.abbr} ${signed(r.short.pick === "home" ? r.short.line : -r.short.line)}`,
      line: r.short.line,
      open: g.open?.spread ?? null,
      model: one(-r.pred.margin),
      edge: null,
      stars: r.short.stars,
      tag: r.short.stars === 3 ? "short-strong" : "short",
      note,
      latest: g.odds?.spread ?? null,
    });
  if (r.shortMl)
    out.push({
      ...base,
      id: `${g.id}-short-ml`,
      market: "moneyline",
      pick: `${g[r.shortMl.pick].team.abbr} ML`,
      line: r.shortMl.price,
      price: r.shortMl.price,
      openHome: g.odds?.mlHome ?? null,
      openAway: g.odds?.mlAway ?? null,
      open: null,
      model: one(100 * r.pred.homeWinProb),
      edge: null,
      stars: r.shortMl.stars,
      tag: "short-ml",
      note,
      latest: r.shortMl.price,
    });
  return out;
}

async function main() {
  const site = process.argv[2] ?? "site";
  const { fetchWcbbSchedule } = await import("../../src/lib/wcbb/wcbb.server");
  const { games } = await fetchWcbbSchedule();
  let missing: WcbbOutFile | null = null;
  try {
    missing = JSON.parse(await readFile(join(site, "wcbb", "out.json"), "utf8"));
  } catch {
    // totals only
  }
  const now = Date.now();
  const stamp = new Date(now).toISOString();
  const byDay = new Map<string, WcbbSaved[]>();
  const current = new Map<string, number | null>();
  for (const r of runWcbbModel(withOut(games, missing))) {
    const g = r.game;
    const t = Date.parse(g.date);
    if (g.status !== "scheduled" || g.nonDivisionI || t < now || t - now > HOURS * 3_600_000)
      continue;
    current.set(`${g.id}-total`, g.odds?.total ?? null);
    current.set(`${g.id}-short`, g.odds?.spread ?? null);
    const day = etDayKey(g.date);
    byDay.set(day, [...(byDay.get(day) ?? []), ...picksOf(r, stamp)]);
  }
  const dir = join(site, "picks", "wcbb");
  await mkdir(dir, { recursive: true });
  for (const [day, found] of byDay) {
    const file = join(dir, `${day}.json`);
    let saved: WcbbSaved[] = [];
    try {
      saved = JSON.parse(await readFile(file, "utf8")).picks ?? [];
    } catch {
      // first run of the day
    }
    if (!saved.length && !found.length) continue;
    const byId = new Map(saved.map((p) => [p.id, p]));
    for (const p of byId.values()) {
      const line = current.get(p.id);
      if (line != null) Object.assign(p, { latest: line, latestAt: stamp });
    }
    let fresh = 0;
    for (const p of found)
      if (!byId.has(p.id)) {
        byId.set(p.id, p);
        fresh++;
      }
    const picks = [...byId.values()].sort(
      (a, b) => a.tip.localeCompare(b.tip) || a.id.localeCompare(b.id),
    );
    await writeFile(file, JSON.stringify({ day, updated: stamp, picks }, null, 1));
    console.log(`wcbb ${day}: ${picks.length} ★ picks, ${fresh} new`);
  }
}

if (process.argv[1]?.endsWith("wcbb-picks.ts"))
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
