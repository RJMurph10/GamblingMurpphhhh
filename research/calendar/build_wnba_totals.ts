/**
 * WNBA ★ totals for the calendar, 2024 to 2026: the site's own model (runWnbaModel) on the wnba-history files and
 * the site's season files (2025 on). Replaces the old rule's rows in public/data/past-bets and the WNBA days in calendar-past.json.
 *   npx tsx research/calendar/build_wnba_totals.ts <folder: wnba-history .gz and -teams.json, s2026.json>
 */
import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { gradeWnbaSeason, runWnbaModel } from "../../src/lib/wnba/wnba-model";
import type { WnbaGame } from "../../src/lib/wnba/wnba";
import type { PastRow } from "../../src/lib/shared/past-bets";
import { easternDayOf } from "../../src/lib/shared/home-dates";

const dir = process.argv[2];
const poss = (b: number[]) => b[1] - b[6] + b[8] + 0.44 * b[5];
const json = (f: string) => JSON.parse(readFileSync(f, "utf8"));
const make = (
  id: string,
  date: string,
  h: [string, number],
  a: [string, number],
  neutral: boolean,
  p: number | undefined,
  close: (number | null)[] | null | undefined,
  open: (number | null)[] | null | undefined,
  abbr: (id: string) => string,
) =>
  ({
    id,
    date,
    status: "final",
    neutral,
    home: { team: { id: h[0], abbr: abbr(h[0]) }, score: h[1] },
    away: { team: { id: a[0], abbr: abbr(a[0]) }, score: a[1] },
    possessions: p,
    odds: close
      ? { spread: close[0] ?? null, total: close[1] ?? null, mlHome: null, mlAway: null }
      : undefined,
    open: open ? { spread: open[0] ?? null, total: open[1] ?? null } : undefined,
  }) as unknown as WnbaGame;

function history(y: number): WnbaGame[] {
  const teams = json(`${dir}/${y}-teams.json`);
  const names = new Map(teams.map((t: { id: string; abbr: string }) => [t.id, t.abbr]));
  const abbr = (id: string) => String(names.get(id) ?? id);
  return gunzipSync(readFileSync(`${dir}/${y}.gz`))
    .toString()
    .trim()
    .split("\n")
    .map((l) => JSON.parse(l))
    .map((r) =>
      make(
        r.id,
        r.date,
        r.h,
        r.a,
        r.neutral,
        r.bs && Math.round(5 * (poss(r.bs.h) + poss(r.bs.a))) / 10,
        r.close,
        r.open,
        abbr,
      ),
    );
}
function seasonFile(y: number): WnbaGame[] {
  const f = json(`${dir}/s${y}.json`);
  return f.games.map((r: never[]) =>
    make(
      r[0],
      r[1],
      [r[2], r[3]],
      [r[4], r[5]],
      Boolean(r[6]),
      r[12],
      r[9],
      r[13],
      (id) => f.teams[id]?.[0] ?? id,
    ),
  );
}

const rows: PastRow[] = [];
for (const y of [2024, 2025, 2026]) {
  // the site's own files where it has them (its pages must add up to the calendar), else the research copy
  const model = runWnbaModel(y > 2024 ? seasonFile(y) : history(y));
  console.log(y, gradeWnbaSeason(model).best);
  for (const r of model) {
    const b = r.best;
    if (!b?.result) continue;
    const v = b.result === "win" ? 1 : b.result === "loss" ? -1 : 0;
    rows.push([
      "wnba",
      r.game.date,
      r.game.id,
      r.game.away.team.abbr,
      r.game.home.team.abbr,
      "wnba-total",
      "total",
      b.pick,
      b.line,
      null,
      null,
      null,
      v,
      v > 0 ? 0.9091 : v,
      0,
    ]);
  }
}
const days: Record<string, [number, number, number, number]> = {};
for (let y = 2018; y <= 2026; y++) {
  const path = `public/data/past-bets/${y}.json`;
  // every other row stays exactly as it's written
  const text = readFileSync(path, "utf8").split("\n");
  const kept = text
    .slice(1)
    .filter((l) => l.startsWith("[") && !l.includes('"wnba-total"'))
    .map((l) => l.replace(/,$/, ""));
  const old = text.filter((l) => l.includes('"wnba-total"')).length;
  const mine = rows.filter((r) => easternDayOf(r[1]).startsWith(`${y}`));
  const all = [
    ...kept.map((l) => [JSON.parse(l), l] as [PastRow, string]),
    ...mine.map((r) => [r, JSON.stringify(r)] as [PastRow, string]),
  ].sort((a, b) => a[0][1].localeCompare(b[0][1]));
  for (const [b] of all.filter(([x]) => x[0] === "wnba")) {
    const d = (days[easternDayOf(b[1])] ??= [0, 0, 0, 0]);
    d[b[12] > 0 ? 0 : b[12] < 0 ? 1 : 2] += 1;
    d[3] += b[13];
  }
  if (!old && !mine.length) continue;
  console.log(y, "old rows out", old, "new in", mine.length);
  writeFileSync(path, `${text[0]}\n${all.map(([, l]) => l).join(",\n")}\n]}\n`);
}
const saved = "src/data/shared/calendar-past.json";
const past = json(saved);
past.leagues.wnba = Object.fromEntries(
  Object.entries(days)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([d, r]) => [d, [r[0], r[1], r[2], Math.round(r[3] * 100) / 100]]),
);
writeFileSync(saved, JSON.stringify(past));
