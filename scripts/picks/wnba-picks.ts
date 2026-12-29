/**
 * WNBA ★ totals before tip-off (GitHub Actions, mlb-picks.yml, May to October): the site's own model on the live schedule, each
 * ★ total (1.5+ points off the opener) logged the first time it appears at the number that can be bet right then,
 * with the opener beside it. Graded by grade-picks.mjs. Same file format as nba-picks.ts.
 *
 *   npx tsx scripts/picks/wnba-picks.ts <picks-dir>      writes <picks-dir>/wnba/<ET day>.json
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { etDayKey } from "../../src/lib/wnba/wnba";
import { BEST_TOTAL_EDGE, runWnbaModel, type WnbaModelRow } from "../../src/lib/wnba/wnba-model";

const HOURS = 36;
const TOPIC = process.env.NTFY_TOPIC ?? "";

export interface WnbaSaved {
  id: string;
  game: string;
  tip: string;
  market: "total";
  pick: string;
  line: number;
  open: number | null;
  model: number;
  edge: number;
  best: true;
  tag: "star";
  firstSeen: string;
  latest: number | null;
  latestAt: string;
}

export function pickOf(r: WnbaModelRow, stamp: string): WnbaSaved | null {
  const b = r.best;
  if (!b) return null;
  const g = r.game;
  const line = g.odds?.total ?? b.line;
  // the number has caught up with the model: nothing left to bet
  if ((r.pred.total - line) * (b.pick === "over" ? 1 : -1) < BEST_TOTAL_EDGE) return null;
  return {
    id: `${g.id}-total`,
    game: `${g.away.team.abbr} @ ${g.home.team.abbr}`,
    tip: g.date,
    market: "total",
    pick: `${b.pick === "over" ? "Over" : "Under"} ${line}`,
    line,
    open: g.open?.total ?? null,
    model: Math.round(r.pred.total * 10) / 10,
    edge: Math.round(b.edge * 10) / 10,
    best: true,
    tag: "star",
    firstSeen: stamp,
    latest: g.odds?.total ?? null,
    latestAt: stamp,
  };
}

async function main() {
  const out = join(process.argv[2] ?? "picks", "wnba");
  const { fetchWnbaSchedule } = await import("../../src/lib/wnba/wnba.server");
  const { games } = await fetchWnbaSchedule();
  const now = Date.now();
  const stamp = new Date(now).toISOString();
  const soon = runWnbaModel(games).filter((r) => {
    const t = Date.parse(r.game.date);
    return r.game.status === "scheduled" && t > now && t - now < HOURS * 3_600_000;
  });
  if (!soon.length) return console.log(`no WNBA games in the next ${HOURS} h`);
  await mkdir(out, { recursive: true });
  const fresh: WnbaSaved[] = [];
  for (const day of new Set(soon.map((r) => etDayKey(r.game.date)))) {
    const file = join(out, `${day}.json`);
    let saved: WnbaSaved[] = [];
    try {
      saved = JSON.parse(await readFile(file, "utf8")).picks ?? [];
    } catch {
      // first ★ of the day
    }
    const byId = new Map(saved.map((p) => [p.id, p]));
    for (const r of soon.filter((x) => etDayKey(x.game.date) === day)) {
      const old = byId.get(`${r.game.id}-total`);
      if (old) {
        if (r.game.odds?.total != null)
          Object.assign(old, { latest: r.game.odds.total, latestAt: stamp });
        continue;
      }
      const p = pickOf(r, stamp);
      if (!p) continue;
      byId.set(p.id, p);
      fresh.push(p);
    }
    if (!byId.size) continue;
    const picks = [...byId.values()].sort(
      (a, b) => a.tip.localeCompare(b.tip) || a.id.localeCompare(b.id),
    );
    await writeFile(file, JSON.stringify({ day, updated: stamp, picks }, null, 1));
  }
  console.log(`wnba: ${fresh.length} new ★ totals`);
  const file = process.env.SENT_FILE;
  const sent: string[] = file ? await readFile(file, "utf8").then(JSON.parse, () => []) : [];
  const send = fresh.filter((p) => !sent.includes(p.id));
  if (!send.length || !TOPIC) return;
  const res = await fetch(`https://ntfy.sh/${encodeURIComponent(TOPIC)}`, {
    method: "POST",
    headers: { Title: `WNBA ★ totals: ${send.length} new`, Tags: "basketball", Priority: "high" },
    body: `${send.map((p) => `★ ${p.pick} · ${p.game} (opened ${p.open ?? "?"}, model ${p.model})`).join("\n")}\nThe edge is at the opener: skip it if the number has moved past the model.`,
  });
  if (res.ok && file) await writeFile(file, JSON.stringify([...sent, ...send.map((p) => p.id)]));
}

if (process.argv[1]?.endsWith("wnba-picks.ts"))
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
