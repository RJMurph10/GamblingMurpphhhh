import fs from "node:fs";
import { buildTotalRatings } from "@/lib/nba/nba-model";
const dir = process.argv[2];
const team = (abbr: string) => ({ id: abbr, abbr }) as any;
const load = (s: string) => JSON.parse(fs.readFileSync(`${dir}/nba-lines-${s}.json`, "utf8")).filter((r: any) => r.type === 2 && r.hs != null)
  .map((r: any) => ({ id: r.id, date: r.date, status: "final", home: { team: team(r.home), score: r.hs }, away: { team: team(r.away), score: r.as } }));
const prev = load("2025-26");
const agg = new Map<string, any>();
for (const g of prev) for (const [t, p, o] of [[g.home.team.id, g.home.score, g.away.score], [g.away.team.id, g.away.score, g.home.score]]) { const a = agg.get(t) ?? { pts: 0, opp: 0, n: 0 }; a.pts += p; a.opp += o; a.n++; agg.set(t, a); }
const prior = [...agg].map(([teamId, a]) => ({ teamId, ppg: a.pts / a.n, oppPpg: a.opp / a.n, games: a.n }));
console.log("prior teams", prior.length, "priorAvg", prior.reduce((s, t) => s + t.ppg, 0) / prior.length);
const cur = load("2026-27");
const before = cur.filter((g: any) => g.date < "2026-11-20");
const t = buildTotalRatings(before, prior, Date.parse("2026-11-20T00:00Z"));
const offs = [...t.off.values()], defs = [...t.def.values()];
const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;
console.log("avg", t.avg, "mean off", mean(offs), "mean def", mean(defs), "n", offs.length, [...t.off.keys()].slice(0, 40).join(" "));
const act = before.slice(-100).map((g: any) => g.home.score + g.away.score);
console.log("recent actual total", mean(act));
