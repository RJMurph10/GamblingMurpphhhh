import fs from "node:fs";
import { runNbaModel } from "@/lib/nba/nba-model";
import type { NbaGame, NbaPriorTeam } from "@/lib/nba/nba";
const dir = process.argv[2];
const seasons = ["2022-23", "2023-24", "2024-25", "2025-26", "2026-27"];
const team = (abbr: string) => ({ id: abbr, abbr, name: abbr, shortName: abbr, displayName: abbr, logo: "", color: "" }) as any;
const out: string[] = ["season,id,date,home,away,hs,as,so,sc,to,tc,mlh,mla,pm,pt,sp_pick,sp_line,sp_edge,sp_best,sp_res,to_pick,to_line,to_edge,to_best,to_res"];
let prior: NbaPriorTeam[] = [];
for (const s of seasons) {
  const raw = JSON.parse(fs.readFileSync(`${dir}/nba-lines-${s}.json`, "utf8")).filter((r: any) => r.type === 2 && r.hs != null);
  const games: NbaGame[] = raw.map((r: any) => ({
    id: r.id, date: r.date, status: "final", statusDetail: "Final", period: 4, clock: "", part: "reg",
    home: { team: team(r.home), score: r.hs, periods: [] }, away: { team: team(r.away), score: r.as, periods: [] },
    odds: { spread: r.close?.[0] ?? null, total: r.close?.[1] ?? null, mlHome: r.close?.[2] ?? null, mlAway: r.close?.[3] ?? null,
      spreadOpen: r.open?.[0] ?? null, totalOpen: r.open?.[1] ?? null },
  })) as any;
  const byId = new Map(raw.map((r: any) => [r.id, r]));
  for (const m of runNbaModel(games, prior)) {
    const r: any = byId.get(m.game.id);
    out.push([s, r.id, r.date, r.home, r.away, r.hs, r.as, r.open?.[0] ?? "", r.close?.[0] ?? "", r.open?.[1] ?? "", r.close?.[1] ?? "", r.close?.[2] ?? "", r.close?.[3] ?? "",
      m.pred.margin.toFixed(3), m.pred.total.toFixed(3),
      m.spread?.pick ?? "", m.spread?.line ?? "", m.spread?.edge.toFixed(3) ?? "", m.spread ? +m.spread.best : "", m.spread?.result ?? "",
      m.total?.pick ?? "", m.total?.line ?? "", m.total?.edge.toFixed(3) ?? "", m.total ? +m.total.best : "", m.total?.result ?? ""].join(","));
  }
  const agg = new Map<string, { pts: number; opp: number; n: number }>();
  for (const g of games) for (const [t, p, o] of [[g.home.team.id, g.home.score!, g.away.score!], [g.away.team.id, g.away.score!, g.home.score!]] as const) {
    const a = agg.get(t) ?? { pts: 0, opp: 0, n: 0 }; a.pts += p; a.opp += o; a.n++; agg.set(t, a); }
  prior = [...agg].filter(([, a]) => a.n >= 40).map(([teamId, a]) => ({ teamId, ppg: a.pts / a.n, oppPpg: a.opp / a.n, games: a.n }));
}
fs.writeFileSync(`${dir}/replay.csv`, out.join("\n") + "\n");
console.log(out.length - 1);
