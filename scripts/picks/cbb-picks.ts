/**
 * Men's college basketball ★ picks at the opener: run with the NBA picks job (GitHub Actions). Uses the
 * site's own model on the live schedule and records each ★ total (model 6+ points off the opening total) and
 * ★ spread (6+ off the opening spread, home-court games; a ★ since Dec 2026)
 * the first time it appears, with the line and time, then tracks where the total goes until tip.
 * Same file format as nba-picks.ts: <out-dir>/cbb/<ET day>.json; graded by grade-picks.mjs.
 *
 *   npx tsx scripts/picks/cbb-picks.ts <out-dir>
 *   NTFY_TOPIC=...   optional phone alert for new ★ picks
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { etDayKey } from "../../src/lib/cbb/cbb";
import { runCbbModel } from "../../src/lib/cbb/cbb-model";
import { fetchCbbSchedule } from "../../src/lib/cbb/cbb.server";

const OUT = process.argv[2] ?? "picks";
const TOPIC = process.env.NTFY_TOPIC ?? "";
const HOURS = 36;

interface Saved {
  id: string;
  game: string;
  tip: string;
  market: "total" | "spread";
  pick: string;
  line: number;
  open: number | null;
  model: number;
  edge: number;
  best: boolean;
  /** 3 = the strongest rules (every bet is still 1 unit). */
  stars?: 1 | 2 | 3;
  firstSeen: string;
  latest: number | null;
  latestAt: string;
  alerted: boolean;
}

async function main() {
  const { games } = await fetchCbbSchedule();
  const now = Date.now();
  const stamp = new Date().toISOString();
  const byDay = new Map<string, Saved[]>();
  for (const r of runCbbModel(games)) {
    const g = r.game;
    if (g.status !== "scheduled" || g.nonDivisionI) continue;
    if (Date.parse(g.date) - now > HOURS * 3_600_000 || Date.parse(g.date) < now) continue;
    const day = etDayKey(g.date);
    const list = byDay.get(day) ?? [];
    // ★ spread (since Dec 2026): 6+ off the opening spread, home-court games; `line` is the home team's number
    const sp = r.spread;
    if (sp) {
      const team = sp.pick === "home" ? g.home.team.abbr : g.away.team.abbr;
      // the number that can be bet right now; the model picks off the opener
      const line = g.odds?.spread ?? sp.line;
      const num = sp.pick === "home" ? line : -line;
      list.push({
        id: `${g.id}-spread`,
        game: `${g.away.team.abbr} @ ${g.home.team.abbr}`,
        tip: g.date,
        market: "spread",
        pick: `${team} ${num > 0 ? "+" : ""}${num}`,
        line,
        open: g.open?.spread ?? null,
        model: Math.round(-r.pred.margin * 10) / 10,
        edge: Math.round(sp.edge * 10) / 10,
        best: true,
        stars: sp.stars,
        firstSeen: stamp,
        latest: g.odds?.spread ?? null,
        latestAt: stamp,
        alerted: false,
      });
    }
    byDay.set(day, list);
    const b = r.best;
    if (!b || b.rule !== "edge") continue;
    const dir = b.pick === "over" ? 1 : -1;
    const line = g.odds?.total ?? b.line;
    list.push({
      id: `${g.id}-total`,
      game: `${g.away.team.abbr} @ ${g.home.team.abbr}`,
      tip: g.date,
      market: "total",
      pick: `${b.pick === "over" ? "Over" : "Under"} ${line}`,
      line,
      open: g.open?.total ?? null,
      model: Math.round((b.line + dir * b.edge) * 10) / 10,
      edge: Math.round(b.edge * 10) / 10,
      best: true,
      stars: b.stars,
      firstSeen: stamp,
      latest: g.odds?.total ?? null,
      latestAt: stamp,
      alerted: false,
    });
    byDay.set(day, list);
  }
  // keep tracking the line for picks already saved, even ones the model has since dropped
  const live = new Map<string, number | null>(
    games
      .filter((g) => g.status === "scheduled")
      .flatMap((g) => [
        [`${g.id}-total`, g.odds?.total ?? null] as const,
        [`${g.id}-spread`, g.odds?.spread ?? null] as const,
      ]),
  );
  await mkdir(join(OUT, "cbb"), { recursive: true });
  const fresh: Saved[] = [];
  const days = new Set([
    ...byDay.keys(),
    etDayKey(new Date(now)),
    etDayKey(new Date(now + 86_400_000)),
  ]);
  for (const day of days) {
    const file = join(OUT, "cbb", `${day}.json`);
    let saved: Saved[] = [];
    try {
      saved = JSON.parse(await readFile(file, "utf8")).picks ?? [];
    } catch {
      // first run of the day
    }
    const byId = new Map(saved.map((p) => [p.id, p]));
    for (const p of byId.values())
      if (live.has(p.id) && live.get(p.id) != null) {
        p.latest = live.get(p.id)!;
        p.latestAt = stamp;
      }
    for (const p of byDay.get(day) ?? [])
      if (!byId.has(p.id)) {
        byId.set(p.id, p);
        fresh.push(p);
      }
    if (!byId.size) continue;
    const picks = [...byId.values()].sort(
      (a, b) => a.tip.localeCompare(b.tip) || a.id.localeCompare(b.id),
    );
    await writeFile(file, JSON.stringify({ day, updated: stamp, picks }, null, 1));
    console.log(`${day}: ${picks.length} ★ picks`);
  }
  if (!fresh.length || !TOPIC) return;
  const lines = fresh.map(
    (p) =>
      `${"★".repeat(p.stars ?? 1)} ${p.pick} · ${p.game} (opened ${p.open ?? "?"}, ${p.edge} off)`,
  );
  const res = await fetch(`https://ntfy.sh/${encodeURIComponent(TOPIC)}`, {
    method: "POST",
    headers: {
      Title: `College hoops ★: ${fresh.length} new`,
      Tags: "basketball",
      Priority: "high",
    },
    body: `${lines.join("\n")}\nThe edge is at the opener: skip it if the number has moved 2+ points.`,
  });
  console.log(`ntfy: ${res.status}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
