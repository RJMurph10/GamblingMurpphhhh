/**
 * Runs the site's WNBA totals ratings (src/lib/wnba/wnba-totals.ts) over 2018-2026 and writes every game's inputs and each
 * season's ending state for site_fit.py.   npx tsx research/wnba/open_model/site_dump.ts <folder of wnba-history .gz files> <out.json>
 */
import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { TotalsWalk, walkTotals, type TotalsState } from "../../../src/lib/wnba/wnba-totals";
import type { WnbaGame } from "../../../src/lib/wnba/wnba";

const [dir, out] = process.argv.slice(2);
type Raw = {
  id: string;
  date: string;
  type: number;
  neutral: boolean;
  h: [string, number];
  a: [string, number];
  close?: (number | string | null)[];
  open?: (number | null)[];
  bs?: { h: number[]; a: number[] };
};
const poss = (b: number[]) => b[1] - b[6] + b[8] + 0.44 * b[5];
const rows: unknown[] = [];
const states: Record<string, TotalsState> = {};
let state: TotalsState | undefined;
for (let y = 2018; y <= 2026; y++) {
  const raw = gunzipSync(readFileSync(`${dir}/${y}.gz`))
    .toString()
    .trim()
    .split("\n")
    .map((l) => JSON.parse(l) as Raw);
  const by = new Map(raw.map((r) => [r.id, r]));
  const games = raw.map(
    (r) =>
      ({
        id: r.id,
        date: r.date,
        status: "final",
        home: { team: { id: r.h[0] }, score: r.h[1] },
        away: { team: { id: r.a[0] }, score: r.a[1] },
        possessions: r.bs ? Math.round(5 * (poss(r.bs.h) + poss(r.bs.a))) / 10 : undefined,
        odds: { total: r.close?.[1] ?? null },
      }) as unknown as WnbaGame,
  );
  const walk = new TotalsWalk(state);
  walkTotals(games, walk, (g, f) => {
    const r = by.get(g.id)!;
    rows.push([
      y,
      g.id,
      g.date,
      f.x,
      f.ready,
      r.h[1] + r.a[1],
      r.open?.[1] ?? null,
      r.close?.[1] ?? null,
      r.a[0],
      r.h[0],
    ]);
  });
  state = walk.state();
  states[y + 1] = state;
}
writeFileSync(out, JSON.stringify({ rows, states }));
console.log(rows.length, "games");
